#!/usr/bin/env node
import fs from 'node:fs';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  artifactDigest, assertAuthenticode, assertDeveloperId, assets, check, expectedIdentity, native, product,
  releaseTag, signingConfig, UnsignedArtifact, verifyBlockmap, verifyMacSignature, verifyUpdateInfo
} from './release-policy.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const release = path.join(root, 'release');
const [command, platform] = process.argv.slice(2);
const env = process.env;

function checkReleaseTag() {
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  check(lock.version === version && lock.packages[''].version === version, 'Desktop package and lock versions differ');
  return releaseTag(version, env, (...args) => native('git', ['-C', root, ...args]).trim());
}

function authenticode(file) {
  // The target path is data, never PowerShell source.
  return JSON.parse(native('pwsh', ['-NoProfile', '-NonInteractive', '-Command', [
    "$ErrorActionPreference = 'Stop'",
    '$sig = Get-AuthenticodeSignature -LiteralPath $env:KM_SIGNATURE_TARGET',
    '$version = (Get-Item -LiteralPath $env:KM_SIGNATURE_TARGET).VersionInfo',
    '$hash = if ($sig.SignerCertificate) { $sig.SignerCertificate.GetCertHashString([System.Security.Cryptography.HashAlgorithmName]::SHA256) }',
    '@{status = [string]$sig.Status; type = [string]$sig.SignatureType; sha256 = $hash; name = $version.ProductName; version = $version.ProductVersion} | ConvertTo-Json -Compress'
  ].join('\n')], { KM_SIGNATURE_TARGET: file }));
}

function windowsInstaller(file) {
  const signature = authenticode(file);
  check(signature.name === product && signature.version === version, 'Unexpected Windows installer name or version');
  return signature;
}

function onNativeRunner() {
  check((platform === 'win' && process.platform === 'win32') || (platform === 'mac' && process.platform === 'darwin'),
    'Signature checks must run on the target operating system');
}

async function packageSigned() {
  onNativeRunner();
  checkReleaseTag();
  const yaml = await import('js-yaml');
  const config = signingConfig(platform, env, yaml.load(fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8')));
  const { build, Platform } = await import('electron-builder');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'km-signed-'));
  try {
    const file = path.join(temp, 'distribution.yml');
    fs.writeFileSync(file, yaml.dump(config));
    await build({ projectDir: root, targets: (platform === 'win' ? Platform.WINDOWS : Platform.MAC).createTarget(),
      config: file, publish: 'never' });
    if (platform === 'mac') {
      const { notarizeSignedMac } = await import('./notarize-mac.mjs');
      for (const image of assets(platform, version).images) {
        await notarizeSignedMac(path.join(release, image));
      }
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function inspectMacContainer(file, inspectApp) {
  const image = file.endsWith('.dmg');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'km-inspect-'));
  let mounted = false;
  try {
    if (image) {
      native('hdiutil', ['attach', '-readonly', '-nobrowse', '-noautoopen', '-mountpoint', temp, file]);
      mounted = true;
    } else {
      native('ditto', ['-x', '-k', file, temp]);
    }
    const app = path.join(temp, product + '.app');
    const entries = fs.readdirSync(temp);
    check(fs.lstatSync(app).isDirectory() && entries.filter(name => name.endsWith('.app')).length === 1,
      'Expected a single application bundle in ' + path.basename(file));
    if (!image) check(entries.every(name => name === product + '.app' || name === '.DS_Store'), 'Unexpected ZIP contents');
    inspectApp(app);
    const binary = path.join(app, 'Contents', 'MacOS', product);
    const arch = file.includes('-arm64.') ? 'arm64' : 'x86_64';
    check(native('lipo', ['-archs', binary]).trim() === arch, 'Wrong application architecture');
    check(native('plutil', ['-extract', 'CFBundleShortVersionString', 'raw', '-o', '-', path.join(app, 'Contents', 'Info.plist')]).trim() === version,
      'Wrong app version');
  } finally {
    if (mounted) native('hdiutil', ['detach', temp]);
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function stage(from, to, target) {
  for (const name of assets(target, version).files) {
    const source = path.join(from, name);
    check(fs.lstatSync(source).isFile(), 'Unexpected release asset type');
    fs.copyFileSync(source, path.join(to, name), fs.constants.COPYFILE_EXCL);
  }
}

async function verifyDistribution() {
  onNativeRunner();
  check(!fs.existsSync(path.join(release, 'verified')), 'Refusing to reuse a previous verification directory');
  const scratch = fs.mkdtempSync(path.join(release, '.verifying-'));
  try {
    stage(release, scratch, platform);
    const digest = await inspectDistribution(scratch);
    expectedIdentity(platform, env);
    fs.renameSync(scratch, path.join(release, 'verified'));
    if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT, platform + '_digest=' + digest + '\n');
    console.log('Verified ' + platform + ' release ' + version + ' (' + digest + ')');
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

async function inspectDistribution(verified) {
  const { updates, images, metadata } = assets(platform, version);
  const digest = await artifactDigest(verified, platform, version);
  if (platform === 'win') {
    assertAuthenticode(windowsInstaller(path.join(verified, updates[0])), env);
    assertAuthenticode(authenticode(path.join(release, 'win-unpacked', product + '.exe')), env);
  } else {
    for (const name of [...updates, ...images]) {
      const file = path.join(verified, name);
      if (name.endsWith('.dmg')) verifyMacSignature(file, env, native);
      inspectMacContainer(file, app => verifyMacSignature(app, env, native));
    }
  }
  const yaml = await import('js-yaml');
  await verifyUpdateInfo(yaml.load(fs.readFileSync(path.join(verified, metadata), 'utf8')), platform, version, verified);
  for (const name of updates) await verifyBlockmap(path.join(verified, name));
  check(await artifactDigest(verified, platform, version) === digest, 'Artifacts changed during verification');
  return digest;
}

async function assemble() {
  const tag = checkReleaseTag();
  const destination = path.join(root, '..', 'desktop-artifacts');
  const sources = new Map();
  for (const target of ['win', 'mac']) {
    const directory = path.join(root, '..', 'downloaded', 'desktop-release-' + target);
    const expected = env[target.toUpperCase() + '_DIGEST'];
    check(expected && await artifactDigest(directory, target, version) === expected, 'Missing or changed ' + target + ' distribution');
    sources.set(target, directory);
  }
  check(env.GITHUB_OUTPUT, 'Expected a GitHub publishing job');
  fs.mkdirSync(destination);
  for (const [target, directory] of sources) stage(directory, destination, target);
  fs.appendFileSync(env.GITHUB_OUTPUT, 'version=' + version + '\ntag=' + tag + '\n');
}

function checkAdHocApp(file) {
  native('codesign', ['--verify', '--strict', '--deep', '--all-architectures', file]);
  const details = native('codesign', ['--display', '--verbose=4', file]);
  assert.throws(() => assertDeveloperId(details, {}), UnsignedArtifact);
}

function checkReview() {
  onNativeRunner();
  if (platform === 'win') {
    const signature = authenticode(path.join(release, 'win-unpacked', product + '.exe'));
    assert.throws(() => assertAuthenticode(signature, {}), UnsignedArtifact);
  } else {
    const bundles = fs.readdirSync(release).filter(name => /^mac(?:-arm64|-x64)?$/.test(name));
    check(bundles.length, 'Missing unpacked macOS review bundle');
    for (const name of bundles) checkAdHocApp(path.join(release, name, product + '.app'));
  }
}

async function checkReviewInstallers() {
  checkReview();
  const { updates, images, metadata } = assets(platform, version);
  const yaml = await import('js-yaml');
  const info = yaml.load(fs.readFileSync(path.join(release, metadata), 'utf8'));
  // Default unsigned macOS builds include both DMGs in their update metadata.
  // Distribution excludes them because stapling changes the final DMG bytes.
  await verifyUpdateInfo(info, platform, version, release, true);
  for (const entry of info.files) {
    await verifyBlockmap(path.join(release, entry.url));
    console.log(entry.url, 'SHA-512', entry.sha512);
  }
  if (platform === 'win') {
    const installer = windowsInstaller(path.join(release, updates[0]));
    assert.throws(() => assertAuthenticode(installer, {}), UnsignedArtifact);
  } else {
    for (const name of [...updates, ...images]) {
      const file = path.join(release, name);
      if (name.endsWith('.dmg')) {
        native('hdiutil', ['verify', file]);
        assert.throws(() => verifyMacSignature(file, {}, native), UnsignedArtifact);
      }
      inspectMacContainer(file, app => {
        checkAdHocApp(app);
        assert.throws(() => verifyMacSignature(app, {}, native), UnsignedArtifact);
      });
    }
  }

  // Exercise the actual pre-upload command. An absent key, an absent tool or a
  // malformed file is not proof that the signature gate rejected the release.
  await assert.rejects(verifyDistribution(), UnsignedArtifact);
  check(!fs.existsSync(path.join(release, 'verified')), 'An unsigned distribution reached the upload directory');
  console.log('Verified installer structure, metadata and block maps. Distribution rejected before upload.');
}

switch (command) {
  case 'reference':
    checkReleaseTag();
    expectedIdentity('win', env);
    expectedIdentity('mac', env);
    break;
  case 'package': await packageSigned(); break;
  case 'verify': await verifyDistribution(); break;
  case 'assemble': await assemble(); break;
  case 'check-review-installers': await checkReviewInstallers(); break;
  case 'check-review':
    checkReview();
    console.log('Native ' + platform + ' review build correctly rejected for distribution.');
    break;
  default: throw new Error('Expected reference, package, verify, assemble, check-review-installers or check-review');
}

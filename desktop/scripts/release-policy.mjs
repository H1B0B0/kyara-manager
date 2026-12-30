import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const product = 'Kyara Manager Desktop';
export const bundleId = 'com.kyara.manager.desktop';

export function check(condition, reason) {
  if (!condition) throw new Error(reason);
}

export function native(tool, args, extraEnv = {}) {
  const result = spawnSync(tool, args, { encoding: 'utf8', windowsHide: true, env: { ...process.env, ...extraEnv } });
  if (result.error) throw result.error;
  check(result.status === 0, tool + ' verification failed: ' + result.stderr);
  return result.stdout + '\n' + result.stderr;
}

export function releaseTag(version, env, git) {
  check(/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(version), 'Expected a stable desktop version');
  const tag = 'desktop-v' + version;
  check(env.GITHUB_EVENT_NAME === 'push' && env.GITHUB_REF_TYPE === 'tag' &&
    env.RELEASE_CREATED === 'true' && env.RELEASE_DELETED === 'false' && env.RELEASE_FORCED === 'false' &&
    env.GITHUB_REF === 'refs/tags/' + tag, 'Release requires a new push of the exact desktop version tag');
  check(git('rev-parse', '--is-shallow-repository') === 'false', 'Release requires full tag history');
  const commit = ref => git('rev-parse', '--verify', ref + '^{commit}');
  const head = commit('HEAD');
  const refs = [env.GITHUB_REF, 'refs/remotes/origin/main', env.GITHUB_SHA, env.RELEASE_AFTER];
  check(head && refs.every(ref => ref && commit(ref) === head), 'The tag, event and checkout must match the current main commit');
  const current = version.split('.').map(Number);
  for (const previous of git('tag', '--list', 'desktop-v*').split(/\r?\n/)) {
    if (previous === tag || !/^desktop-v\d+\.\d+\.\d+$/.test(previous)) continue;
    const parts = previous.slice('desktop-v'.length).split('.').map(Number);
    const difference = current.findIndex((value, i) => value !== parts[i]);
    check(difference >= 0 && current[difference] > parts[difference], 'Desktop version must increase');
  }
  return tag;
}

export function expectedIdentity(platform, env) {
  if (platform === 'win') {
    const pin = env.DESKTOP_WIN_CERT_SHA256;
    check(typeof pin === 'string' && /^[a-f0-9]{64}$/i.test(pin), 'Set DESKTOP_WIN_CERT_SHA256 to the expected certificate fingerprint');
    return pin.toUpperCase();
  }
  check(platform === 'mac', 'Expected win or mac');
  const name = env.DESKTOP_MAC_DEVELOPER_ID;
  const team = env.APPLE_TEAM_ID;
  check(typeof team === 'string' && /^[A-Z0-9]{10}$/.test(team), 'Missing or invalid APPLE_TEAM_ID');
  check(typeof name === 'string' && /^Developer ID Application: [^\r\n]+ \([A-Z0-9]{10}\)$/.test(name) &&
    name.endsWith(' (' + team + ')'), 'Set DESKTOP_MAC_DEVELOPER_ID to the expected full Developer ID Application identity');
  const pin = env.DESKTOP_MAC_CERT_SHA256;
  check(typeof pin === 'string' && /^[a-f0-9]{64}$/i.test(pin), 'Set DESKTOP_MAC_CERT_SHA256 to the expected Developer ID certificate fingerprint');
  return { name, team, pin: pin.toUpperCase() };
}

export function signingConfig(platform, env, config) {
  const identity = expectedIdentity(platform, env);
  const credentials = platform === 'mac'
    ? ['CSC_LINK', 'CSC_KEY_PASSWORD', 'APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD']
    : ['WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD'];
  for (const key of credentials) check(env[key]?.trim(), 'Missing required signing configuration: ' + key);
  check(config.productName === product && config.appId === bundleId, 'Unexpected application identity');
  const result = structuredClone(config);
  // Review packaging uses an ad-hoc hook. Never execute it for distribution.
  delete result.afterPack;
  result.forceCodeSigning = true;
  if (platform === 'mac') {
    result.mac.identity = identity.name.slice('Developer ID Application: '.length);
    result.mac.hardenedRuntime = true;
    // electron-builder's built-in notary submission runs before afterSign.
    // Our hook checks the actual leaf certificate first, then submits the app.
    result.mac.notarize = false;
    result.afterSign = fileURLToPath(new URL('./notarize-mac.mjs', import.meta.url));
    // The updater consumes ZIPs. A DMG is separately notarized and stapled after
    // building, so its pre-stapling hash must never appear in latest-mac.yml.
    result.dmg = { ...result.dmg, sign: true, writeUpdateInfo: false };
  }
  return result;
}

export function assertAuthenticode(signature, env) {
  check(signature?.status === 'Valid' && signature.type === 'Authenticode', 'Invalid or missing embedded Authenticode signature');
  check(signature.sha256?.toUpperCase() === expectedIdentity('win', env), 'Unexpected Windows signing certificate');
}

export function assertDeveloperId(details, env, diskImage = false) {
  check(!/^(?:Signature=adhoc|CodeDirectory .*flags=.*adhoc)/im.test(details), 'Ad-hoc signatures cannot be distributed');
  const { name, team } = expectedIdentity('mac', env);
  const field = key => details.split(/\r?\n/).find(line => line.startsWith(key + '='))?.slice(key.length + 1);
  check(field('Authority') === name && field('TeamIdentifier') === team, 'Unexpected Developer ID Application identity');
  if (!diskImage) {
    check(field('Identifier') === bundleId, 'Unexpected app bundle identifier');
    check(/^CodeDirectory .*flags=.*\bruntime\b/m.test(details), 'Missing macOS hardened runtime');
  }
}

export function verifyMacCode(file, env, run) {
  const diskImage = file.endsWith('.dmg');
  const details = run('codesign', ['--display', '--verbose=4', file]);
  assertDeveloperId(details, env, diskImage);
  const { team, pin } = expectedIdentity('mac', env);
  // Match Apple's Developer ID CA and Application OIDs (TN3127), not merely a
  // certificate containing a plausible common name. Check all slices and nested code.
  const requirement = 'anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] exists' +
    ' and certificate leaf[field.1.2.840.113635.100.6.1.13] exists and certificate leaf[subject.OU] = "' + team + '"';
  run('codesign', ['--verify', '--strict', '--all-architectures', '--deep', '--verbose=2', file]);
  run('codesign', ['--verify', '--strict', '--all-architectures', '-R=' + requirement, file]);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'km-leaf-'));
  try {
    const prefix = path.join(directory, 'certificate-');
    run('codesign', ['--display', '--extract-certificates=' + prefix, file]);
    // codesign numbers the DER chain from zero, starting with the signer.
    const leaf = prefix + '0';
    check(fs.existsSync(leaf) && fs.lstatSync(leaf).isFile() && fs.statSync(leaf).size > 0, 'Missing Developer ID leaf certificate');
    const actual = createHash('sha256').update(fs.readFileSync(leaf)).digest('hex').toUpperCase();
    check(actual === pin, 'Unexpected Developer ID certificate fingerprint');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

export function verifyMacSignature(file, env, run) {
  verifyMacCode(file, env, run);
  const diskImage = file.endsWith('.dmg');
  run('xcrun', ['stapler', 'validate', file]);
  const policy = run('spctl', ['--assess', '--verbose=4', '--type',
    ...(diskImage ? ['open', '--context', 'context:primary-signature'] : ['execute']), file]);
  check(/^source=Notarized Developer ID\r?$/m.test(policy), 'Gatekeeper did not confirm notarization');
}

export function assets(platform, version) {
  check(/^\d+\.\d+\.\d+$/.test(version), 'Unexpected desktop version');
  const prefix = 'Kyara-Manager-Desktop-' + version + '-';
  const suffixes = platform === 'mac' ? ['mac-arm64', 'mac-x64'] : ['win-x64'];
  const updates = suffixes.map(arch => prefix + arch + (platform === 'mac' ? '.zip' : '.exe'));
  const images = platform === 'mac' ? suffixes.map(arch => prefix + arch + '.dmg') : [];
  const metadata = platform === 'mac' ? 'latest-mac.yml' : 'latest.yml';
  return { updates, images, metadata, files: [...updates, ...images, ...updates.map(name => name + '.blockmap'), metadata] };
}

export async function checksum(file) {
  const stat = fs.lstatSync(file);
  check(stat.isFile() && stat.size > 0, 'Missing or invalid release asset: ' + path.basename(file));
  const hash = createHash('sha512');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('base64');
}

export async function verifyUpdateInfo(info, platform, version, directory) {
  const { updates } = assets(platform, version);
  check(info?.version === version && Array.isArray(info.files) && info.files.length === updates.length &&
    !info.packages && updates.includes(info.path), 'Unexpected updater metadata');
  const remaining = new Set(updates);
  for (const entry of info.files) {
    check(remaining.delete(entry.url) && !entry.packageInfo, 'Unexpected or duplicate updater URL');
    const file = path.join(directory, entry.url);
    const digest = await checksum(file);
    check(entry.sha512 === digest && (entry.url !== info.path || info.sha512 === digest), 'Updater checksum mismatch');
    if (entry.size !== undefined) check(entry.size === fs.statSync(file).size, 'Updater file size mismatch');
  }
}

// Bind the exact set of already-verified bytes (including update metadata and
// blockmaps) to a job output, independently of the artifact transport.
export async function artifactDigest(directory, platform, version) {
  const { files } = assets(platform, version);
  const actual = fs.readdirSync(directory);
  check(actual.length === files.length && actual.every(file => files.includes(file)), 'Unexpected set of release artifacts');
  const digest = createHash('sha256');
  for (const file of files) digest.update(JSON.stringify([file, await checksum(path.join(directory, file))]));
  return digest.digest('hex');
}

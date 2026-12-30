import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { load } from 'js-yaml';
import { createHash } from 'node:crypto';
import { buildBlockMap } from 'app-builder-lib/out/targets/blockmap/blockmap.js';
import { notarize } from '@electron/notarize';
import { notarizeSignedMac } from '../scripts/notarize-mac.mjs';

vi.mock('@electron/notarize', () => ({ notarize: vi.fn() }));
import {
  artifactDigest, assertAuthenticode, assertDeveloperId, assets, checksum, releaseTag,
  native, signingConfig, UnsignedArtifact, verifyBlockmap, verifyMacSignature, verifyUpdateInfo
} from '../scripts/release-policy.mjs';

it('executes the native tool entry point with per-call arguments and fails closed on errors', () => {
  const sample = 'review path with spaces';
  expect(native(process.execPath, ['-e', 'console.log(process.env.KM_TEST_TARGET)'],
    { KM_TEST_TARGET: sample }).trim()).toBe(sample);
  expect(() => native(process.execPath, ['-e', 'process.exit(1)'])).toThrow('verification failed');
});

// No real signing material. The native tools are exercised separately on unsigned
// review packages, while these tests cover the acceptance paths on every OS.
const pin = 'ab'.repeat(32);
const team = 'TEST000001';
const name = 'Developer ID Application: Fixture (' + team + ')';
const win = { DESKTOP_WIN_CERT_SHA256: pin };
const leaf = Buffer.from('synthetic leaf bytes');
const mac = {
  DESKTOP_MAC_DEVELOPER_ID: name,
  APPLE_TEAM_ID: team,
  DESKTOP_MAC_CERT_SHA256: createHash('sha256').update(leaf).digest('hex')
};
const valid = { type: 'Authenticode', status: 'Valid', sha256: pin.toUpperCase() };
const details = [
  'Identifier=com.kyara.manager.desktop', 'CodeDirectory v=20500 flags=0x10000(runtime)',
  'Authority=' + name, 'Authority=Developer ID Certification Authority', 'TeamIdentifier=' + team
].join('\n');
function macTool(tool: string, args: string[], certificate: Buffer | null = leaf) {
  const prefix = args.find(arg => arg.startsWith('--extract-certificates='))?.split('=')[1];
  if (prefix) {
    if (certificate) fs.writeFileSync(prefix + '0', certificate);
    fs.writeFileSync(prefix + '1', leaf); // A matching issuer must never substitute for the leaf.
  }
  return tool === 'codesign' ? details : 'source=Notarized Developer ID';
}

const config = load(fs.readFileSync(new URL('../electron-builder.yml', import.meta.url), 'utf8'));
const temp: string[] = [];

afterEach(() => {
  for (const dir of temp.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('Desktop distribution trust policy', () => {
  it('keeps signing and publication off all unprivileged runs and publishes only the verified bytes', () => {
    const workflow = load(fs.readFileSync(new URL('../../.github/workflows/desktop-release.yml', import.meta.url), 'utf8'));
    expect(workflow.permissions.contents).toBe('read');
    expect(JSON.stringify(workflow.jobs.verify)).not.toContain('secrets.');
    for (const job of [workflow.jobs.package, workflow.jobs.publish]) {
      expect(job.if).toContain("github.event_name == 'push'");
      expect(job.if).toContain("github.ref_type == 'tag'");
      expect(job.if).toContain('github.event.created');
      expect(job.if).not.toContain('||');
      expect(job.steps[0].with['fetch-depth']).toBe(0);
    }
    const packaging = workflow.jobs.package.steps;
    const upload = packaging.findIndex((step: any) => step.uses?.startsWith('actions/upload-artifact@'));
    const verified = packaging.findIndex((step: any) => step.id === 'verified');
    expect(verified).toBeGreaterThan(0);
    expect(upload).toBeGreaterThan(verified);
    expect(packaging.filter((step: any) => step.uses?.startsWith('actions/upload-artifact@'))).toHaveLength(1);
    expect(packaging[verified].run).toBe('node desktop/scripts/desktop-release.mjs verify ${{ matrix.name }}');
    expect(packaging[verified]['continue-on-error']).toBeUndefined();
    expect(packaging[upload].if).toContain("success() && steps.verified.outcome == 'success'");
    expect(packaging[upload].if).toContain("steps.verified.outputs[format('{0}_digest', matrix.name)] != ''");
    expect(packaging[upload].with.path).toBe('desktop/release/verified/');
    expect(packaging[upload].with['if-no-files-found']).toBe('error');
    expect(workflow.jobs.package.env.DESKTOP_MAC_CERT_SHA256).toContain('vars.DESKTOP_MAC_CERT_SHA256');
    expect(workflow.jobs.publish.needs).toBe('package');
    const publish = workflow.jobs.publish.steps;
    const assemble = publish.findIndex((step: any) => step.run?.endsWith('desktop-release.mjs assemble'));
    expect(assemble).toBeGreaterThan(0);
    expect(publish[assemble].env.WIN_DIGEST).toContain('needs.package.outputs.win_digest');
    expect(publish[assemble].env.MAC_DIGEST).toContain('needs.package.outputs.mac_digest');
    expect(publish.findIndex((step: any) => step.run?.includes('gh release'))).toBeGreaterThan(assemble);
  });

  it('requires an exact new tag on the current main commit and blocks all manual dispatches', () => {
    const event = {
      GITHUB_EVENT_NAME: 'push', GITHUB_REF_TYPE: 'tag', GITHUB_REF: 'refs/tags/desktop-v4.0.1',
      RELEASE_CREATED: 'true', RELEASE_DELETED: 'false', RELEASE_FORCED: 'false',
      GITHUB_SHA: 'new', RELEASE_AFTER: 'new'
    };
    const ref = (patch: Record<string, string>, main = 'new', previous = 'desktop-v3.9.9') =>
      releaseTag('4.0.1', { ...event, ...patch }, (...args: string[]) => {
        if (args[0] === 'tag') return previous + '\ndesktop-v4.0.1';
        if (args[1] === '--is-shallow-repository') return 'false';
        if (args[2] === 'refs/remotes/origin/main^{commit}') return main;
        return args[2] === 'old^{commit}' ? 'old' : 'new';
      });
    expect(ref({})).toBe('desktop-v4.0.1');
    for (const change of [
      { GITHUB_EVENT_NAME: 'workflow_dispatch' }, { GITHUB_REF: 'refs/heads/main' },
      { GITHUB_REF: 'refs/tags/desktop-v4.0.2' }, { GITHUB_SHA: 'old' }, { RELEASE_AFTER: 'old' },
      { RELEASE_CREATED: 'false' }, { RELEASE_DELETED: 'true' }, { RELEASE_FORCED: 'true' }
    ]) expect(() => ref(change)).toThrow();
    expect(() => ref({}, 'old')).toThrow('main');
    expect(() => ref({}, 'new', 'desktop-v4.0.10')).toThrow('increase');
  });

  it('requires credentials only in distribution config and leaves the review hook intact', () => {
    expect(() => signingConfig('win', win, config)).toThrow('WIN_CSC_LINK');
    expect(() => signingConfig('mac', mac, config)).toThrow('CSC_LINK');
    const placeholders = { CSC_LINK: 'fixture', CSC_KEY_PASSWORD: 'fixture', APPLE_ID: 'fixture', APPLE_APP_SPECIFIC_PASSWORD: 'fixture' };
    const signed = signingConfig('mac', { ...mac, ...placeholders }, config);
    expect(signed.forceCodeSigning).toBe(true);
    expect(signed.afterPack).toBeUndefined();
    expect(signed.mac).toMatchObject({ identity: 'Fixture (' + team + ')', hardenedRuntime: true, notarize: false });
    expect(signed.afterSign).toContain('notarize-mac.mjs');
    expect(signed.dmg).toMatchObject({ sign: true, writeUpdateInfo: false });
    expect(signed.publish).toEqual(config.publish);
    expect(config.mac.identity).toBeNull();
    expect(config.afterPack).toContain('after-pack.cjs');
  });

  it('requires a valid embedded Windows signature and the expected SHA-256 certificate fingerprint', () => {
    expect(() => assertAuthenticode(valid, win)).not.toThrow();
    expect(() => assertAuthenticode(valid, {})).toThrow('DESKTOP_WIN_CERT_SHA256');
    expect(() => assertAuthenticode({ ...valid, sha256: '01'.repeat(32) }, win)).toThrow('Unexpected');
    for (const status of ['NotSigned', 'NotTrusted', 'HashMismatch', 'UnknownError']) {
      expect(() => assertAuthenticode({ ...valid, status }, win)).toThrow('Authenticode');
    }
    expect(() => assertAuthenticode({ ...valid, type: 'Catalog' }, win)).toThrow();
    expect(() => assertAuthenticode({ ...valid, sha256: null }, win)).toThrow();
  });

  it('rejects ad hoc, missing or different Apple identities and non-hardened apps', () => {
    expect(() => assertDeveloperId(details, mac)).not.toThrow();
    for (const invalid of ['', 'Signature=adhoc', details + '\nSignature=adhoc',
      details.replace('Fixture', 'Wrong'), details.replace('TeamIdentifier=' + team, 'TeamIdentifier=OTHER00001'),
      details.replace('runtime', 'none'), details.replace('com.kyara', 'com.other')]) {
      expect(() => assertDeveloperId(invalid, mac)).toThrow();
    }
    expect(() => assertDeveloperId(details, {})).toThrow('APPLE_TEAM_ID');
    expect(() => assertDeveloperId(details, { ...mac, DESKTOP_MAC_DEVELOPER_ID: '-' })).toThrow();
  });

  it.each(['Fixture.app', 'Fixture.dmg'])('checks the pinned leaf before any notarization of %s and after stapling', async file => {
    vi.mocked(notarize).mockClear();
    const run = vi.fn(macTool);
    for (const invalid of ['', 'oops', 'aa'.repeat(32)]) {
      await expect(notarizeSignedMac(file, { ...mac, DESKTOP_MAC_CERT_SHA256: invalid }, run)).rejects.toThrow(/fingerprint/);
    }
    for (const certificate of [null, Buffer.from('other leaf')]) {
      const wrong = (tool: string, args: string[]) => macTool(tool, args, certificate);
      await expect(notarizeSignedMac(file, mac, wrong)).rejects.toThrow(/leaf certificate|fingerprint/);
      expect(() => verifyMacSignature(file, mac, wrong)).toThrow(/leaf certificate|fingerprint/);
    }
    expect(notarize).not.toHaveBeenCalled();
    run.mockClear();
    await notarizeSignedMac(file, mac, run);
    expect(notarize).toHaveBeenCalledOnce();
    const prefixes = run.mock.calls.flatMap(([, args]) => args.filter(arg => arg.startsWith('--extract-certificates=')));
    expect(prefixes).toHaveLength(2);
    for (const arg of prefixes) expect(fs.existsSync(path.dirname(arg.split('=')[1]))).toBe(false);
  });

  it.each(['Fixture.app', 'Fixture.dmg'])('requires chain, strict verification, staple and Gatekeeper for %s', file => {
    const run = vi.fn(macTool);
    verifyMacSignature(file, mac, run);
    expect(run).toHaveBeenCalledWith('codesign', expect.arrayContaining(['--deep', '--strict', '--all-architectures']));
    expect(run).toHaveBeenCalledWith('codesign', expect.arrayContaining([expect.stringContaining('anchor apple generic')]));
    expect(run).toHaveBeenCalledWith('xcrun', ['stapler', 'validate', file]);
    expect(run).toHaveBeenCalledWith('spctl', expect.arrayContaining([file.endsWith('.dmg') ? 'open' : 'execute']));
    expect(() => verifyMacSignature(file, mac, (tool: string, args: string[]) =>
      tool === 'spctl' ? 'source=Developer ID' : macTool(tool, args))).toThrow('notarization');
    for (const step of ['--verify', 'stapler', '--assess']) {
      expect(() => verifyMacSignature(file, mac, (tool: string, args: string[]) => {
        if (args.includes(step)) throw new Error('Rejected by ' + step);
        return macTool(tool, args);
      })).toThrow('Rejected by ' + step);
    }
  });

  it('only treats an explicit negative signature result as proof of rejection', () => {
    expect(() => assertAuthenticode({ status: 'NotSigned' }, {})).toThrow(UnsignedArtifact);
    expect(() => assertAuthenticode({ status: 'HashMismatch' }, {})).not.toThrow(UnsignedArtifact);
    expect(() => assertAuthenticode(valid, {})).not.toThrow(UnsignedArtifact);
    expect(() => verifyMacSignature('app.app', {}, () => 'Signature=adhoc')).toThrow(UnsignedArtifact);
    expect(() => verifyMacSignature('image.dmg', {}, () => {
      throw new Error('codesign: code object is not signed at all');
    })).toThrow(UnsignedArtifact);
    expect(() => verifyMacSignature('image.dmg', {}, () => {
      throw new Error('codesign: tool missing');
    })).not.toThrow(UnsignedArtifact);
  });

  it.each(['win', 'mac'])('checks %s review metadata and electron-builder block maps against each actual file', async target => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-review-maps-'));
    temp.push(dir);
    const { updates, images } = assets(target, '4.0.1');
    const entries = [];
    for (const [index, url] of [...updates, ...images].entries()) {
      const file = path.join(dir, url);
      fs.writeFileSync(file, Buffer.alloc(100_000 + index, index + 10));
      const { sha512, size } = await buildBlockMap(file, 'gzip', file + '.blockmap');
      entries.push({ url, sha512, size });
      await expect(verifyBlockmap(file)).resolves.toBeUndefined();
    }
    const info = { version: '4.0.1', path: updates[0], sha512: entries[0].sha512, files: entries };
    const inspect = () => verifyUpdateInfo(info, target, '4.0.1', dir, true);
    await expect(inspect()).resolves.toBeUndefined();
    if (target === 'mac') {
      // The signed distribution must still use ZIP-only metadata after DMG stapling.
      await expect(verifyUpdateInfo(info, target, '4.0.1', dir)).rejects.toThrow('metadata');
      const last = entries.pop()!;
      await expect(inspect()).rejects.toThrow('metadata');
      entries.push(last);
    }
    const file = path.join(dir, entries.at(-1)!.url);
    fs.writeFileSync(file, Buffer.alloc(fs.statSync(file).size, 99));
    await expect(verifyBlockmap(file)).rejects.toThrow('checksum');
    await expect(inspect()).rejects.toThrow('checksum');
  });

  it.each(['win', 'mac'])('binds every %s artifact, updater URL and checksum to the verified set', async target => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-artifacts-'));
    temp.push(dir);
    const { updates, images, files, metadata } = assets(target, '4.0.1');
    expect(updates).toHaveLength(target === 'win' ? 1 : 2);
    expect(images).toHaveLength(target === 'win' ? 0 : 2);
    for (const file of files) fs.writeFileSync(path.join(dir, file), 'fixture ' + file);
    const entries = await Promise.all(updates.map(async (url: string) => ({ url, sha512: await checksum(path.join(dir, url)) })));
    const info = { version: '4.0.1', path: updates[0], sha512: entries[0].sha512, files: entries };
    const verify = (patch: any) => verifyUpdateInfo({ ...info, ...patch }, target, '4.0.1', dir);
    await expect(verify({})).resolves.toBeUndefined();
    await expect(verify({ path: '../unknown' })).rejects.toThrow();
    await expect(verify({ files: [] })).rejects.toThrow();
    await expect(verify({ packages: { x64: { path: 'other' } } })).rejects.toThrow();
    await expect(verify({ sha512: 'wrong' })).rejects.toThrow();
    await expect(verify({ files: [{ ...entries[0], url: 'https://example.invalid' }, ...entries.slice(1)] })).rejects.toThrow();
    await expect(verify({ files: [{ ...entries[0], sha512: 'wrong' }, ...entries.slice(1)] })).rejects.toThrow();
    const digest = () => artifactDigest(dir, target, '4.0.1');
    const expected = await digest();
    for (const file of [metadata, ...updates, ...images, updates[0] + '.blockmap']) {
      fs.appendFileSync(path.join(dir, file), 'changed');
      expect(await digest()).not.toBe(expected);
      fs.writeFileSync(path.join(dir, file), 'fixture ' + file);
    }
    fs.writeFileSync(path.join(dir, 'unverified.exe'), 'extra');
    await expect(digest()).rejects.toThrow('Unexpected set');
  });
});

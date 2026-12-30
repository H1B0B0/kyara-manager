// Make a disposable copy of a committed revision. Never run npm version or touch a ref.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

if (process.argv.length !== 3) throw new Error('Usage: node scripts/review-v3/prepare.mjs <new-directory>');
const dest = path.resolve(process.argv[2]);
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const plan = {
  sha, extension: '2.9.0', desktop: '1.4.0', android: '1.4.0', code: 19,
  base: { extension: '2.8.29', desktop: '1.3.11', android: '1.3.4', code: 17 },
  reservedPlay: { android: '1.3.5', code: 18 }
};
for (const channel of ['extension', 'desktop', 'android']) {
  const previous = plan.reservedPlay[channel] ?? plan.base[channel];
  assert.match(plan[channel], /^\d+\.\d+\.\d+$/);
  assert(plan[channel].localeCompare(previous, 'en', { numeric: true }) > 0);
}
assert(plan.code > Math.max(plan.base.code, plan.reservedPlay.code));
fs.mkdirSync(dest); // fail on reuse, including existing checkouts
const archive = execFileSync('git', ['archive', '--format=tar', sha], { maxBuffer: 128 * 1024 * 1024 });
execFileSync('tar', ['-xf', '-'], { cwd: dest, input: archive });
process.chdir(dest);
fs.mkdirSync('review-results');
const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
for (const [prefix, channel] of [['', 'extension'], ['desktop/', 'desktop']]) {
  const files = ['package.json', 'package-lock.json'];
  if (!prefix) files.push('manifest.json');
  for (const file of files) {
    const data = JSON.parse(fs.readFileSync(prefix + file, 'utf8'));
    for (const meta of file === 'package-lock.json' ? [data, data.packages['']] : [data]) {
      assert.equal(meta.version, plan.base[channel], 'Recheck the public version before preparing ' + channel);
      meta.version = plan[channel];
    }
    writeJson(prefix + file, data);
  }
}

// The public Gradle release build falls back to the debug key. Remove both
// signing paths in this scratch copy, including automatic debug key generation.
const gradle = 'mobile/app/build.gradle.kts';
let source = fs.readFileSync(gradle, 'utf8').replace(/\r\n/g, '\n');
function replaceOnce(pattern, value) {
  assert.equal(source.split(pattern).length, 2, 'Unexpected Gradle layout: ' + pattern);
  source = source.replace(pattern, value);
}
replaceOnce('versionCode = ' + plan.base.code + '\n', 'versionCode = ' + plan.code + '\n');
replaceOnce('versionName = "' + plan.base.android + '"', 'versionName = "' + plan.android + '"');
replaceOnce(/    signingConfigs \{[\s\S]+?\n    \}\n/, '');
replaceOnce(/            val customRelease = [^\n]+\n            signingConfig = [^\n]+/, '            signingConfig = null');
replaceOnce('        debug {\n', '        debug {\n            signingConfig = null\n');
assert.doesNotMatch(source, /ANDROID_KEYSTORE|signingConfigs|signingConfig = (?!null)/);
fs.writeFileSync(gradle, source);
writeJson('review-results/plan.json', plan);
console.log(plan);

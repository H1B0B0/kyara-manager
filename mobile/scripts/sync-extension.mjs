#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(__dirname, '..');
const rootDir = path.resolve(mobileDir, '..');
const rootDistDir = path.join(rootDir, 'dist');
const androidExtDir = path.join(mobileDir, 'app', 'src', 'main', 'assets', 'extension');
const noRootBuild = process.argv.includes('--no-root-build');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

if (!noRootBuild) {
  console.log('⚡ Building root Chrome extension dist/...');
  execFileSync(process.execPath, [path.join(rootDir, 'scripts', 'build.mjs')], {
    cwd: rootDir,
    stdio: 'inherit'
  });
}

if (!fs.existsSync(rootDistDir)) {
  throw new Error(`Extension dist directory not found at ${rootDistDir}`);
}

if (fs.existsSync(androidExtDir)) {
  fs.rmSync(androidExtDir, { recursive: true, force: true });
}
fs.mkdirSync(androidExtDir, { recursive: true });

copyDir(path.join(rootDistDir, 'content'), path.join(androidExtDir, 'content'));
copyDir(path.join(rootDistDir, 'sidepanel'), path.join(androidExtDir, 'sidepanel'));
copyDir(path.join(rootDistDir, 'icons'), path.join(androidExtDir, 'icons'));
fs.copyFileSync(path.join(rootDistDir, 'manifest.json'), path.join(androidExtDir, 'manifest.json'));

console.log('✅ Synced extension assets into mobile/app/src/main/assets/extension.');

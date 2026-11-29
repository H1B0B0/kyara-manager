const { execFileSync } = require('node:child_process');
const path = require('node:path');

/**
 * Re-signs unsigned macOS `.app` bundles with a valid ad-hoc deep signature after electron-builder
 * customizes Info.plist and resources, preventing Apple Silicon Gatekeeper "damaged app" errors.
 */
exports.afterPack = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appPath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  console.log(`[afterPack] Ad-hoc deep signing ${appPath}`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', appPath], { stdio: 'inherit' });
};

import path from 'node:path';
import { notarize } from '@electron/notarize';
import { native, product, verifyMacCode, verifyMacSignature } from './release-policy.mjs';

export async function notarizeSignedMac(appPath, env = process.env, run = native) {
  verifyMacCode(appPath, env, run);
  await notarize({
    appPath,
    appleId: env.APPLE_ID,
    appleIdPassword: env.APPLE_APP_SPECIFIC_PASSWORD,
    teamId: env.APPLE_TEAM_ID
  });
  verifyMacSignature(appPath, env, run);
}

// electron-builder waits for this hook before creating the ZIP and DMG.
export async function afterSign({ appOutDir }) {
  await notarizeSignedMac(path.join(appOutDir, product + '.app'));
}

import fs from 'node:fs';
import path from 'node:path';

const RESTART_MARKER = 'update-restart.json';
const RESTART_MAX_AGE_MS = 10 * 60 * 1000;

// The Windows NSIS installer forwards this flag when it launches an updated app.
export function isWindowsUpdateLaunch(platform: NodeJS.Platform, argv: readonly string[]): boolean {
  return platform === 'win32' && argv.includes('--updated');
}

export function rememberRequestedUpdateRestart(userData: string, version: string): void {
  try {
    fs.writeFileSync(
      path.join(userData, RESTART_MARKER),
      JSON.stringify({ version, requestedAt: Date.now() }),
      { mode: 0o600 }
    );
  } catch {
    // The restart can proceed. Without a readable marker it will open in the tray.
  }
}

export function shouldShowDesktopOnLaunch(
  userData: string,
  version: string,
  platform: NodeJS.Platform,
  argv: readonly string[],
  wasOpenedAsHidden = false
): boolean {
  if (argv.includes('--hidden') || wasOpenedAsHidden) return false;
  if (!isWindowsUpdateLaunch(platform, argv)) return true;

  const marker = path.join(userData, RESTART_MARKER);
  try {
    const raw = fs.readFileSync(marker, 'utf8');
    fs.unlinkSync(marker);
    const request = JSON.parse(raw);
    if (request?.version !== version || typeof request.requestedAt !== 'number') return false;
    const age = Date.now() - request.requestedAt;
    return age >= 0 && age < RESTART_MAX_AGE_MS;
  } catch {
    return false;
  }
}

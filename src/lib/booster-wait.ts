import type { BoosterWaitReason } from './booster-selection';
import { t } from './i18n';

export function boosterWaitText(reason: BoosterWaitReason): string {
  return t(`packWait_${reason}`);
}

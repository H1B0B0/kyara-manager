import { kyaraApi } from './api';
import { appendJournal } from './journal';
import type { RecordsSummary, RecordTier } from '../types/records';

interface Sound {
  id: number;
  title: string;
  artist: string;
  rarity: RecordTier;
}

const TIERS: RecordTier[] = ['C', 'R', 'L'];
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
const isId = (value: unknown): value is number => isCount(value) && value > 0;
const isDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));

function isSound(value: any): value is Sound {
  return isId(value?.id) && TIERS.includes(value.rarity)
    && typeof value.title === 'string' && Boolean(value.title.trim())
    && typeof value.artist === 'string';
}

/** Keep public metadata in memory only. Account state is read afresh, never shared. */
let catalog: { eventId: string; sounds: Sound[]; expiresAt: number } | undefined;

async function getCatalog(eventId: string, total: number): Promise<Sound[]> {
  if (catalog?.eventId === eventId && catalog.expiresAt > Date.now() && catalog.sounds.length === total) {
    return catalog.sounds;
  }
  const response = await kyaraApi('/sounds', { auth: false });
  if (!Array.isArray(response?.sounds)) return [];
  const sounds = response.sounds.filter(isSound).map(({ id, title, artist, rarity }: Sound) => ({ id, title, artist, rarity }));
  if (sounds.length !== total || new Set(sounds.map((s: Sound) => s.id)).size !== total) return [];
  catalog = { eventId, sounds, expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
  return sounds;
}

export async function readRecordsSummary(): Promise<RecordsSummary | undefined> {
  const data = await kyaraApi('/me/sounds');
  if (!isId(data?.total) || !isCount(data.notes) || !Array.isArray(data.owned) || !data.owned.every(isId)) return;
  const ids = new Set<number>(data.owned);
  if (ids.size > data.total) return;
  const event = data.event;
  const end = isDate(event?.end) ? event.end : '';
  const counterUntil = isDate(event?.counterUntil) ? event.counterUntil : '';
  const chance = event?.chance;
  const summary: RecordsSummary = {
    total: data.total, owned: ids.size, notes: data.notes, end, counterUntil,
    drops: event?.drops === true && Date.parse(end) > Date.now(),
    counter: event?.counter === true && Date.parse(counterUntil) > Date.now(),
    chance: Number.isFinite(chance) && chance >= 0 && chance <= 1 ? chance : 0
  };

  // A stale or unavailable public catalogue must not hide a valid personal balance.
  const sounds = await getCatalog(event?.id ?? '', data.total).catch(() => []);
  if (!sounds.length) return summary;
  const tiers: RecordsSummary['tiers'] = {};
  for (const tier of TIERS) {
    const price = event?.prices?.[tier];
    const duplicateNotes = event?.notesPerDouble?.[tier];
    tiers[tier] = {
      total: 0, owned: 0,
      ...(isCount(price) && { price }),
      ...(isCount(duplicateNotes) && { duplicateNotes })
    };
  }
  let matched = 0;
  for (const { id, title, artist, rarity } of sounds) {
    const tier = tiers[rarity]!;
    tier.total++;
    if (!ids.has(id)) continue;
    tier.owned++;
    matched++;
    if (id === (data.profileSound?.id ?? data.profileSound)) summary.profile = { title, artist };
  }
  if (matched === ids.size) summary.tiers = tiers;
  else catalog = undefined;
  return summary;
}

/** One optional sound per booster, including each result of open-many. */
export function extractSoundDrops(results: any[]) {
  return results.flatMap((result) => {
    const drop = result?.sound;
    if (!isSound(drop?.sound) || typeof drop.isNew !== 'boolean' || !isCount(drop.notes)) return [];
    const { id, title, artist, rarity } = drop.sound;
    return [{ id, title, artist, tier: rarity, isNew: drop.isNew as boolean, notes: drop.notes as number }];
  });
}

export async function journalSoundDrops(results: any[]) {
  const sounds = extractSoundDrops(results);
  if (!sounds.length) return;
  const labels = sounds.map(({ title, artist, isNew, notes }) =>
    `${title} · ${artist}${isNew ? ' ✦' : ` (+${notes} ♪)`}`
  );
  await appendJournal('booster', `Kyara Records ♪ ${labels.join(' / ')}`, { sounds });
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { kyaraApi } from '../src/content/api';
import { appendJournal } from '../src/content/journal';
import { navigateSpaTo } from '../src/content/automation/spa-navigator';

vi.mock('../src/content/api', () => ({ kyaraApi: vi.fn() }));
vi.mock('../src/content/journal', () => ({ appendJournal: vi.fn() }));
vi.mock('../src/content/state', () => ({ state: { disposed: false } }));

const api = vi.mocked(kyaraApi);
const sounds = [
  { id: 2, title: 'Track A', artist: 'A', rarity: 'C' },
  { id: 3, title: 'Track B', artist: 'B', rarity: 'R' },
  { id: 8, title: 'Track C', artist: 'C', rarity: 'L' }
];
const event = {
  id: 'test', end: '2027-01-29T22:00:00Z', counterUntil: '2027-02-01T22:00:00Z',
  drops: true, counter: true, chance: 0.2, prices: { C: 30, R: 60, L: 120 },
  notesPerDouble: { C: 5, R: 10, L: 20 }
};
const account = { event, total: 3, notes: 0, owned: [3], profileSound: 3 };

describe('Kyara Records', () => {
  let records: typeof import('../src/content/records');
  beforeEach(async () => {
    vi.resetModules();
    vi.resetAllMocks();
    records = await import('../src/content/records');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('only caches public metadata and respects different notes and profile sounds per account', async () => {
    const { readRecordsSummary } = records;
    api.mockResolvedValueOnce(account).mockResolvedValueOnce({ sounds })
      .mockResolvedValueOnce({ ...account, owned: [2, 8, 8], notes: 35, profileSound: null });
    const first = await readRecordsSummary();
    expect(first).toMatchObject({
      total: 3, owned: 1, notes: 0, drops: true, counter: true, chance: 0.2,
      profile: { title: 'Track B', artist: 'B' },
      tiers: { R: { owned: 1, total: 1, price: 60, duplicateNotes: 10 }, L: { owned: 0 } }
    });
    const second = await readRecordsSummary();
    expect(second).toMatchObject({ owned: 2, notes: 35, tiers: { R: { owned: 0 }, L: { owned: 1 } } });
    expect(second?.profile).toBeUndefined();
    api.mockResolvedValueOnce(account);
    expect(await readRecordsSummary()).toEqual(first);
    expect(api.mock.calls).toEqual([['/me/sounds'], ['/sounds', { auth: false }], ['/me/sounds'], ['/me/sounds']]);
  });

  it('retains a valid empty collection if the public catalogue fails, without fabricating totals', async () => {
    const { readRecordsSummary } = records;
    api.mockResolvedValueOnce({ ...account, event: null, owned: [], profileSound: null })
      .mockRejectedValueOnce(new Error('offline'));
    const summary = await readRecordsSummary();
    expect(summary).toMatchObject({ owned: 0, total: 3, notes: 0, drops: false, counter: false });
    expect(summary?.tiers).toBeUndefined();
    api.mockResolvedValueOnce({ owned: [0], notes: -1 });
    expect(await readRecordsSummary()).toBeUndefined();
  });

  it('distinguishes the end of drops from the counter closing', async () => {
    const { readRecordsSummary } = records;
    vi.setSystemTime(new Date(event.end));
    api.mockResolvedValueOnce(account).mockResolvedValueOnce({ sounds });
    expect(await readRecordsSummary()).toMatchObject({ drops: false, counter: true });
    vi.setSystemTime(new Date(event.counterUntil));
    api.mockResolvedValueOnce(account).mockResolvedValueOnce({ sounds });
    expect(await readRecordsSummary()).toMatchObject({ drops: false, counter: false });
  });

  it('journals V3 rewards once per batch, separate from card rarity and chakra', async () => {
    const { journalSoundDrops } = records;
    await journalSoundDrops([{ cards: [] }, { sound: { isNew: true } }]);
    expect(appendJournal).not.toHaveBeenCalled();
    await journalSoundDrops([
      { sound: { sound: sounds[1], isNew: true, notes: 0 } },
      { cards: [{ id: 2 }] },
      { sound: { sound: sounds[2], isNew: false, notes: 20 } }
    ]);
    expect(appendJournal).toHaveBeenCalledTimes(1);
    expect(appendJournal).toHaveBeenCalledWith('booster', expect.stringContaining('+20 ♪'), {
      sounds: [expect.objectContaining({ tier: 'R', isNew: true }), expect.objectContaining({ tier: 'L', notes: 20 })]
    });
  });

  it('rejects duplicate catalogue IDs and stale metadata, preserving the private balance', async () => {
    api.mockResolvedValueOnce(account).mockResolvedValueOnce({ sounds: [sounds[0], sounds[0], sounds[2]] });
    expect(await records.readRecordsSummary()).toEqual(expect.objectContaining({ notes: 0, owned: 1 }));
    api.mockResolvedValueOnce(account).mockResolvedValueOnce({ sounds });
    expect((await records.readRecordsSummary())?.tiers?.R?.owned).toBe(1);
    api.mockResolvedValueOnce({ ...account, owned: [22], notes: 7 });
    const changed = await records.readRecordsSummary();
    expect(changed?.notes).toBe(7);
    expect(changed?.tiers).toBeUndefined();
    expect(changed?.profile).toBeUndefined();
    api.mockResolvedValueOnce({ ...account, notes: -1 });
    expect(await records.readRecordsSummary()).toBeUndefined();
  });

  it('does not store media links or misclassify card-only pulls as records', () => {
    const track = { ...sounds[0], audioUrl: 'https://example.invalid/fixture', artwork: 'ignored' };
    expect(records.extractSoundDrops([{ cards: [track] }, { sound: { sound: track, notes: 5, isNew: false } }]))
      .toEqual([{ id: 2, title: 'Track A', artist: 'A', tier: 'C', isNew: false, notes: 5 }]);
  });

  it('leaves the Records player in place while automated tasks run', async () => {
    vi.stubGlobal('location', { pathname: '/sons' });
    expect(await navigateSpaTo('/ouvrir/all', { owner: 'boosters' })).toBe(false);
    expect(await navigateSpaTo('/jouer/test', { owner: 'games' })).toBe(false);
  });
});

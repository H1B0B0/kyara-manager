/** Kyara Records is independent of the character catalogue and its currencies. */
export type RecordTier = 'C' | 'R' | 'L';

export interface RecordsSummary {
  owned: number;
  total: number;
  notes: number;
  chance: number;
  drops: boolean;
  counter: boolean;
  end: string;
  counterUntil: string;
  tiers?: Partial<Record<RecordTier, {
    owned: number;
    total: number;
    price?: number;
    duplicateNotes?: number;
  }>>;
  profile?: { title: string; artist: string };
}

function collectionNumber(value: unknown): number {
  const parsed = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error('Synchronisation incomplète : identifiant ou quantité de carte invalide.');
  }
  return parsed;
}

// The lean collection contains one row per character. An ambiguous response
// must not make a card look missing or make its duplicates available twice.
export function readCollection(rows: unknown) {
  if (!Array.isArray(rows)) throw new Error('Synchronisation incomplète : collection indisponible.');
  const ids = new Set<number>();
  const items = [];
  for (const entry of rows) {
    const characterId = collectionNumber(entry?.characterId ?? entry?.id);
    const quantities = ['qty', 'count', 'quantity'].filter(key => key in entry).map(key => collectionNumber(entry[key]));
    const qty = quantities[0] ?? 1;
    if (quantities.some(value => value !== qty)) {
      throw new Error('Synchronisation incomplète : quantités de carte contradictoires.');
    }
    if (!characterId || ids.has(characterId)) {
      throw new Error('Synchronisation incomplète : carte non identifiable ou répétée.');
    }
    ids.add(characterId);
    if (qty > 0) items.push({ ...entry, characterId, qty });
  }
  return items;
}

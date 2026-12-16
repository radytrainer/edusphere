export type Count = { total: number; male: number; female: number };
/** `null` is a figure that is not shown. `few` marks a group whose size itself is hidden. */
export type SafeCount = { total: number | null; male: number | null; female: number | null; few: boolean };

const LIMIT = 5;
const small = (n: number) => n > 0 && n < LIMIT;
const splitIsSmall = (c: Count) => small(c.male) || small(c.female) || small(c.total - c.male - c.female);

/**
 * Hides groups of 1–4 people. When hiding one group would let a reader work it out by
 * subtracting the others from the total, the next smallest group is hidden as well.
 */
export function protect<T extends Count>(whole: Count, rows: T[]): { whole: SafeCount; rows: (Omit<T, keyof Count> & SafeCount)[] } {
  const bySize = rows.filter((r) => r.total).sort((a, b) => a.total - b.total);
  const sizes = new Set(bySize.filter((r) => small(r.total)));
  for (const r of bySize) {
    if (!sizes.size || (sizes.size > 1 && [...sizes].reduce((n, x) => n + x.total, 0) >= LIMIT)) break;
    sizes.add(r);
  }
  const splits = new Set([...sizes, ...bySize.filter(splitIsSmall)]);
  if (splits.size === 1) { const next = bySize.find((r) => !splits.has(r)); if (next) splits.add(next); }
  const hide = (c: Count, size: boolean, split: boolean): SafeCount => ({ total: size ? null : c.total, male: size || split ? null : c.male, female: size || split ? null : c.female, few: size });
  return { whole: hide(whole, small(whole.total), splitIsSmall(whole)), rows: rows.map((r) => ({ ...r, ...hide(r, sizes.has(r), splits.has(r)) })) };
}

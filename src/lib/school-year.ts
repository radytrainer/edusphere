import { addYears } from "./utils";

/** Start and end as ISO days. The ministry sets them, so they can differ every year. */
export type YearDates = { year: number; startDate: string; endDate: string };

/** "2026" for a year inside one calendar year, otherwise "2026–2027". */
export const yearName = ({ startDate, endDate }: Pick<YearDates, "startDate" | "endDate">) => {
  const from = startDate.slice(0, 4), to = endDate.slice(0, 4);
  return from === to ? from : `${from}–${to}`;
};

const shifted = (d: YearDates, year: number): YearDates => ({ year, startDate: addYears(d.startDate, year - d.year), endDate: addYears(d.endDate, year - d.year) });

/**
 * Dates of a year: the recorded ones, otherwise a proposal that copies the nearest recorded year.
 * Only the very first year, with nothing to copy, starts as January to December.
 */
export function datesFor(known: YearDates[], year: number): YearDates {
  const nearest = [...known].sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year) || a.year - b.year)[0];
  return nearest ? shifted(nearest, year) : { year, startDate: `${year}-01-01`, endDate: `${year}-12-31` };
}

export type ApplyTo = "one" | "later" | "all";
/** Years that receive new dates when `changed` is saved, including itself. */
export const spreadDates = (known: YearDates[], changed: YearDates, applyTo: ApplyTo): YearDates[] =>
  [changed, ...known.filter((k) => k.year !== changed.year && (applyTo === "all" || (applyTo === "later" && k.year > changed.year))).map((k) => shifted(changed, k.year))];

/** First pair of neighbouring years that overlap, if any. */
export function findOverlap(years: YearDates[]): [YearDates, YearDates] | null {
  const sorted = [...years].sort((a, b) => a.year - b.year);
  for (let i = 1; i < sorted.length; i++) if (sorted[i].startDate <= sorted[i - 1].endDate) return [sorted[i - 1], sorted[i]];
  return null;
}

/** Moves a day to the same relative position in a year with new dates. */
export function moveDay(day: string, from: Pick<YearDates, "startDate" | "endDate">, to: Pick<YearDates, "startDate" | "endDate">) {
  const t = (s: string) => Date.parse(`${s}T00:00:00Z`), share = (t(day) - t(from.startDate)) / (t(from.endDate) - t(from.startDate));
  const days = Math.round((share * (t(to.endDate) - t(to.startDate))) / 86400_000);
  return new Date(t(to.startDate) + days * 86400_000).toISOString().slice(0, 10);
}

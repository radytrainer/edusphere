import { understand, type AskedStatus, type GroupBy, type Question, type Vocabulary } from "./ask";

const STATUS_WORDS: Record<AskedStatus, string> = { ACTIVE: "studying", GRADUATED: "graduated", DROPPED_OUT: "dropped out", SUSPENDED: "suspended", TRANSFERRED: "transferred", WITHDRAWN: "withdrawn" };
export const EMPTY: Question = { years: null, yearLevel: null, programs: [], provinces: [], classNames: [], gender: null, status: null, by: null, unknown: [], reason: null };
const YEAR_WORDS = { generation: "generation", academic: "school year", intake: "started in" };
const provinceName = (v: Pick<Vocabulary, "provinces">, code: string) => v.provinces.find((p) => p.code === code)?.nameEn ?? code;
const span = (y: NonNullable<Question["years"]>, dash: string) => (y.from === y.to ? String(y.from) : `${y.from}${dash}${y.to}`);

/** Writes a question in plain words. Reading the result with `understand` gives the same question back. */
export function phrase(q: Question, v: Pick<Vocabulary, "provinces">) {
  return [
    q.gender === "FEMALE" ? "female students" : q.gender === "MALE" ? "male students" : "students",
    q.status && STATUS_WORDS[q.status],
    q.years && `${q.years.kind === "intake" ? "" : "in "}${YEAR_WORDS[q.years.kind]} ${span(q.years, " to ")}`,
    q.yearLevel && `year ${q.yearLevel}`, ...q.programs, ...q.classNames.map((c) => `class ${c}`),
    q.provinces.length > 0 && `from ${q.provinces.map((c) => provinceName(v, c)).join(" and ")}`,
    q.by && `by ${q.by}`,
  ].filter(Boolean).join(" ");
}

/** What was understood so far, shown as labels while someone types. */
export function labels(q: Question, v: Pick<Vocabulary, "provinces">) {
  return [
    q.years && (q.years.kind === "generation" ? `Generation ${span(q.years, "–")}` : q.years.kind === "academic" ? `School year ${span(q.years, "–")}` : `Started in ${span(q.years, "–")}`),
    q.yearLevel && `Year ${q.yearLevel}`, ...q.programs, ...q.classNames.map((c) => `Class ${c}`), ...q.provinces.map((c) => `From ${provinceName(v, c)}`),
    q.gender && (q.gender === "FEMALE" ? "Female" : "Male"), q.status && STATUS_WORDS[q.status][0].toUpperCase() + STATUS_WORDS[q.status].slice(1), q.by && `By ${q.by}`,
  ].filter((x): x is string => Boolean(x));
}

export type FollowUp = { label: string; q: string };
/** Sensible next questions after an answer: another grouping, one gender, or the generation before and after. */
export function followUps(q: Question, shownBy: GroupBy | null, v: Pick<Vocabulary, "provinces">, generationYears: number[]): FollowUp[] {
  const oneYear = q.years && q.years.from === q.years.to ? q.years : null, oneGeneration = oneYear?.kind === "generation" ? oneYear.from : null;
  const by: GroupBy[] = [];
  if (q.years && !q.classNames.length) by.push("class");
  if (!q.provinces.length) by.push("province");
  if (q.programs.length !== 1) by.push("program");
  if (!oneGeneration) by.push("generation");
  const make = (label: string, change: Partial<Question>) => ({ label, q: phrase({ ...q, ...change }, v) });
  const years = [...generationYears].sort((a, b) => a - b);
  const beside = oneGeneration ? [years.findLast((y) => y < oneGeneration), years.find((y) => y > oneGeneration)] : [];
  return [
    ...by.filter((b) => b !== shownBy).map((b) => make(`By ${b}`, { by: b })),
    q.gender ? make("Male and female", { gender: null }) : make("Only female", { gender: "FEMALE" }),
    ...beside.flatMap((y) => (y ? [make(`Generation ${y}`, { years: { kind: "generation", from: y, to: y, bare: false } })] : [])),
  ];
}

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC").toLowerCase();
export type Suggestion = { text: string; add: string; hint: string };

/** Completes the word being typed, then offers what the question does not say yet. */
export function suggest(text: string, v: Vocabulary, generationYears: number[]): Suggestion[] {
  if (!text.trim()) return [];
  const start = text.search(/\S*$/), typed = plain(text.slice(start)), before = text.slice(0, start), q = understand(text, v);
  const groups: GroupBy[] = ["class", "province", "program", "generation", "status"];
  const terms = [
    ...generationYears.map((y) => ({ add: `generation ${y}`, keys: [String(y), "generation"], hint: "Generation", used: q.years !== null })),
    ...v.programs.map((p) => ({ add: p.code, keys: [p.code, ...p.name.split(/\s+/)], hint: p.name, used: q.programs.includes(p.code) })),
    ...v.provinces.map((p) => ({ add: p.nameEn, keys: [...p.nameEn.split(/\s+/), p.nameKm.replace(/^(រាជធានី|ខេត្ត)/, "")], hint: p.nameKm, used: q.provinces.includes(p.code) })),
    ...(["female", "male"] as const).map((g) => ({ add: g, keys: [g], hint: "Gender", used: q.gender !== null })),
    ...Object.entries(STATUS_WORDS).map(([k, w]) => ({ add: w, keys: [w], hint: "Status", used: q.status === k })),
    ...groups.map((g) => ({ add: `by ${g}`, keys: [`by ${g}`, g], hint: "Compare", used: q.by !== null && q.by !== g })),
  ];
  const found = typed.length ? terms.filter((t) => !t.used && plain(t.add) !== typed && t.keys.some((k) => plain(k).startsWith(typed))) : [];
  const out = found.map((t) => ({ text: before.replace(/\bby\s+$/i, t.add.startsWith("by ") ? "" : "$&") + t.add, add: t.add, hint: t.hint }));
  // A half-typed word is completed first; only finished questions get more words.
  if (!out.length && !q.unknown.length) {
    const base = text.trimEnd(), more = (add: string, hint: string) => out.push({ text: `${base} ${add}`, add, hint });
    if (!q.by) { if (q.years && !q.classNames.length) more("by class", "Compare"); if (!q.provinces.length) more("by province", "Compare"); if (!q.programs.length) more("by program", "Compare"); }
    if (!q.years && generationYears.length) more(`generation ${Math.max(...generationYears.filter((y) => y <= new Date().getFullYear()), Math.min(...generationYears))}`, "Generation");
    if (!q.gender && !/male|ប្រុស|ស្រី/i.test(text)) more("female", "Gender");
  }
  return [...new Map(out.map((s) => [s.text, s])).values()].slice(0, 6);
}

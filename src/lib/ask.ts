/**
 * Turns a plain question, in English or Khmer, into filters and a grouping.
 * Rule based on purpose: answers are exact and repeatable, and no data leaves the school.
 */
export type Vocabulary = { programs: { code: string; name: string; nameKm: string | null }[]; provinces: { code: string; nameEn: string; nameKm: string }[]; classNames: string[] };
export type GroupBy = "class" | "generation" | "program" | "province" | "gender" | "status";
export type AskedStatus = "ACTIVE" | "GRADUATED" | "DROPPED_OUT" | "SUSPENDED" | "TRANSFERRED" | "WITHDRAWN";
export type Question = {
  /** `generation` = graduation year, `academic` = school year, `intake` = first study year. */
  years: { kind: "generation" | "academic" | "intake"; from: number; to: number; /** A year on its own, which could mean either. */ bare: boolean } | null;
  yearLevel: number | null; programs: string[]; provinces: string[]; classNames: string[];
  gender: "MALE" | "FEMALE" | null; status: AskedStatus | null; by: GroupBy | null;
  /** Words that were not understood, shown to the person asking. */
  unknown: string[];
  /** Why this cannot be answered. `null` for a question about numbers of students. */
  reason: Reason | null;
};
export type Reason = "greeting" | "personal" | "results" | "jobs" | "staff" | "unrelated" | "empty";

const SMALL_TALK = /(?<![a-z])(how\s+are\s+(you|u)|how\s+do\s+you\s+do|how\s+is\s+it\s+going|who\s+are\s+you|what\s+are\s+you|what\s+can\s+you\s+do|what\s+is\s+your\s+name|your\s+name|nice\s+to\s+meet\s+you|good\s+(morning|afternoon|evening|night)|hello+|hi+|hey+|thanks?(\s+you)?|bye|goodbye|i\s+love\s+you)(?![a-z])|សួស្តី|សួស្ដី|ជំរាបសួរ|ជម្រាបសួរ|អរគុណ|សុខសប្បាយ(ទេ)?/g;
/** Subjects the school has data about, but that visitors do not get. */
const CLOSED: [Reason, RegExp][] = [
  ["personal", /(?<![a-z])(names?|phones?|telephones?|e-?mails?|address(es)?|contacts?|birthdays?|birth\s*dates?|date\s+of\s+birth|photos?|pictures?|parents?|fathers?|mothers?|who\s+is|student\s+(ids?|codes?))(?![a-z])|ឈ្មោះ|លេខទូរស័ព្ទ|អាសយដ្ឋាន|ថ្ងៃកំណើត|ឪពុក|ម្តាយ/],
  ["results", /(?<![a-z])(grades?|scores?|marks?|gpa|exams?|examinations?|tests?|transcripts?|pass(ed)?|fail(ed)?|best\s+students?|smartest)(?![a-z])|ពិន្ទុ|និទ្ទេស|ប្រឡង/],
  ["jobs", /(?<![a-z])(jobs?|salary|salaries|employ(ed|ment|ers?)|unemployed|work(s|ing)?|compan(y|ies)|careers?|internships?|interns?)(?![a-z])|ការងារ|ប្រាក់ខែ|ក្រុមហ៊ុន|កម្មសិក្សា/],
  ["staff", /(?<![a-z])(teachers?|trainers?|lecturers?|professors?|staff|directors?|principals?)(?![a-z])|គ្រូ|បុគ្គលិក|នាយក/],
];
const SUBJECT = /(?<![a-z])(students?|learners?|graduates?)(?![a-z])|និស្សិត|សិស្ស/;
const COUNTING = /(?<![a-z])(how\s+many|numbers?|totals?|counts?)(?![a-z])|ប៉ុន្មាន|ចំនួន|សរុប/;

const GROUPS: [GroupBy, RegExp][] = [
  ["class", /(?<![a-z])class(es)?(?![a-z])|ថ្នាក់(នីមួយៗ)?/g], ["program", /(?<![a-z])(programs?|programmes?|majors?|skills?)(?![a-z])|ជំនាញ(នីមួយៗ)?/g],
  ["province", /(?<![a-z])(provinces?|hometowns?|where)(?![a-z])|ខេត្ត(នីមួយៗ)?/g], ["generation", /(?<![a-z])(generations?|gen|batch(es)?|promotions?)(?![a-z])|ជំនាន់(នីមួយៗ)?/g],
  ["status", /(?<![a-z])(status(es)?)(?![a-z])|ស្ថានភាព/g], ["gender", /(?<![a-z])(genders?|sex)(?![a-z])|ភេទ/g],
];
const STATUSES: [AskedStatus, RegExp][] = [
  ["DROPPED_OUT", /(?<![a-z])(drop(ped)?[\s-]*outs?|dropped|quit)(?![a-z])|បោះបង់(ការសិក្សា)?/g], ["GRADUATED", /(?<![a-z])(graduated?s?|alumni|finished)(?![a-z])|បញ្ចប់(ការសិក្សា)?/g],
  ["SUSPENDED", /(?<![a-z])suspended(?![a-z])|ព្យួរ(ការសិក្សា)?/g], ["TRANSFERRED", /(?<![a-z])transferred(?![a-z])/g], ["WITHDRAWN", /(?<![a-z])(withdrawn|withdrew)(?![a-z])/g],
  ["ACTIVE", /(?<![a-z])(studying|active|current(ly)?|now)(?![a-z])|កំពុង(សិក្សា|រៀន)|បច្ចុប្បន្ន/g],
];
const STOP = new Set(("a an the i we you me my our want wants need would like to know tell show give find see get please can could what which who how many much number numbers count counts total totals amount all student students learner learners people person persons is are was were be there have has had do does did in on at of for from by with and or per each every into come comes came coming live lives living home study studies studied join joined enrolled it this that these those so only just list compare between school year years more than top most result results data info information male female males females boy boys girl girls man men woman women").split(" "));
const KHMER_STOP = /ខ្ញុំ|ចង់|ដឹង|តើ|មាន|ប៉ុន្មាន|ចំនួន|សរុប|និស្សិត|សិស្ស|នាក់|ក្នុង|នៅ|នៃ|និង|ឬ|របស់|មក|ពី|តាម|មួយ|នីមួយៗ|ទាំងអស់|រៀន|សិក្សា|ឆ្នាំ|បង្ហាញ|ទាំង|គ្នា|ជា|ទេ|៖|។|​/g;
const KEYWORDS = ["student", "students", "female", "females", "male", "males", "class", "classes", "program", "programs", "province", "provinces", "generation", "generations", "gender", "status", "academic", "graduated", "studying", "batch", "intake", "girls", "women", "school", "each", "every", "many", "total", "number"];

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC").toLowerCase();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (s: string) => new RegExp(/[a-z0-9]/.test(s) ? `(?<![a-z0-9])${s.split(/[^a-z0-9]+/).filter(Boolean).map(escape).join("[^a-z0-9]*")}(?![a-z0-9])` : escape(s), "g");

/** One letter wrong, missing, extra or swapped. */
function nearly(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return a === b;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

export function understand(text: string, v: Vocabulary): Question {
  const q: Question = { years: null, yearLevel: null, programs: [], provinces: [], classNames: [], gender: null, status: null, by: null, unknown: [], reason: null };
  let s = ` ${plain(text.slice(0, 300)).replace(/[០-៩]/g, (d) => String(d.charCodeAt(0) - 0x17e0)).replace(/['’]s\b/g, "")} `;

  // Politeness around a real question is ignored; on its own it is small talk.
  const asked = s;
  s = s.replace(SMALL_TALK, " ");
  const smallTalk = s !== asked;

  // Small spelling mistakes are corrected against words the system knows.
  const names = [...v.provinces.map((p) => p.nameEn), ...v.programs.flatMap((p) => [p.code, p.name])].flatMap((n) => plain(n).match(/[a-z]+/g) ?? []);
  const known = new Set([...STOP, ...KEYWORDS, ...names]), targets = [...new Set([...KEYWORDS, ...names.filter((n) => n.length >= 5)])];
  s = s.replace(/[a-z]{4,}/g, (w) => {
    if (known.has(w) || GROUPS.some(([, r]) => new RegExp(`^(?:${r.source})$`).test(w)) || STATUSES.some(([, r]) => new RegExp(`^(?:${r.source})$`).test(w))) return w;
    const close = targets.filter((t) => t.length >= 4 && nearly(w, t));
    // Singular and plural of one word count as a single match.
    return new Set(close.map((t) => t.replace(/e?s$/, ""))).size === 1 ? close[0] : w;
  });

  const take = (r: RegExp, put = " ") => { let hit = false; s = s.replace(r, () => { hit = true; return put; }); return hit; };
  const subject = SUBJECT.test(s), counting = COUNTING.test(s);
  const longest = <T,>(items: { key: T; name: string }[]) => items.filter((i) => i.name).sort((a, b) => b.name.length - a.name.length);

  for (const { key, name } of longest(v.provinces.flatMap((p) => [p.nameEn, p.nameKm.replace(/^(រាជធានី|ខេត្ត)/, "")].map((n) => ({ key: p.code, name: plain(n) })))))
    if (take(word(name))) q.provinces.push(key);
  if (q.provinces.length) take(/(?<![a-z])(?<!(?:by|each|per|every) )(province|city)(?![a-z])|ខេត្ត|រាជធានី/g);
  // "§" marks where a program was named, so that "WEP A" is read as class A of WEP.
  for (const { key, name } of longest(v.programs.flatMap((p) => [p.code, p.name, p.nameKm ?? ""].map((n) => ({ key: p.code, name: plain(n) })))))
    if (take(word(name), " § ") && !q.programs.includes(key)) q.programs.push(key);

  const closed = CLOSED.find(([, r]) => r.test(s))?.[0] ?? null;

  s = s.replace(/(?<![a-z])(?:year|y|yr)\s*([1-6])(?!\d)|([1-6])(?:st|nd|rd|th)[\s-]*year|(first|second|third)[\s-]*year|ឆ្នាំទី\s*([1-6])/g, (_, a, b, c, d) => {
    q.yearLevel = Number(a ?? b ?? d ?? ["first", "second", "third"].indexOf(c) + 1);
    return " ";
  });

  const Y = "((?:19|20|21)\\d{2})";
  const academic = /(?<![a-z])(academic|school|study)\s+years?|(?<![a-z])ay(?![a-z])|ឆ្នាំសិក្សា/.test(s);
  const intake = /(?<![a-z])(intakes?|started|enrolled\s+in|joined\s+in|recruited)(?![a-z])|ជ្រើសរើស/.test(s);
  const generation = /(?<![a-z])(generations?|gen|batch(es)?|promotions?)\s*\d|ជំនាន់(ទី)?\s*\d/.test(s);
  const set = (from: number, to: number, kind?: "generation" | "academic") => {
    q.years = { from: Math.min(from, to), to: Math.max(from, to), kind: kind ?? (academic ? "academic" : intake ? "intake" : "generation"), bare: !kind && !academic && !intake && !generation };
  };
  let m: RegExpMatchArray | null;
  if ((m = s.match(new RegExp(`${Y}\\s*[-–/]\\s*${Y}`)))) {
    const [from, to] = [Number(m[1]), Number(m[2])];
    // "2026-2027" names one school year and "2005-2007" one generation, the way the school writes them.
    if (to - from === 1 && !generation) set(from, from, "academic");
    else if (to - from === 2 && !academic && !intake) set(to, to, "generation");
    else set(from, to);
  } else {
    const all = [...s.matchAll(new RegExp(`(?<!\\d)${Y}(?!\\d)`, "g"))].map((x) => Number(x[1]));
    if (all.length) set(all[0], all.at(-1)!);
  }
  if (q.years) {
    s = s.replace(new RegExp(`(?<!\\d)${Y}(?!\\d)`, "g"), " # ");
    s = s.replace(/(generations?|gen|batch(es)?|promotions?|ជំនាន់(ទី)?)\s*#/g, " ").replace(/ឆ្នាំ\s*#/g, " ");
  }
  take(/(?<![a-z])(academic|school|study)\s+years?|(?<![a-z])(academic|ay|intakes?|started|recruited|to|until|till)(?![a-z])|ឆ្នាំសិក្សា|ជ្រើសរើស|ដល់|[#]/g);

  for (const name of [...v.classNames].sort((a, b) => b.length - a.length)) {
    const n = escape(plain(name));
    if (take(new RegExp(`(?:(?<![a-z])class|ថ្នាក់|§)\\s*${n}(?![a-z0-9])`, "g"))) q.classNames.push(name);
  }
  take(/§/g);

  const female = take(/(?<![a-z])(females?|wom[ae]n|girls?|ladies)(?![a-z])|ស្រី|នារី/g), male = take(/(?<![a-z])(males?|m[ae]n|boys?)(?![a-z])|ប្រុស|បុរស/g);
  if (female !== male) q.gender = female ? "FEMALE" : "MALE";
  for (const [key, r] of STATUSES) if (take(r)) q.status ??= key;
  for (const [key, r] of GROUPS) if (take(r)) q.by ??= key;

  q.unknown = [...new Set(s.replace(KHMER_STOP, " ").split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w && !STOP.has(w)))].slice(0, 8);

  const place = q.years || q.yearLevel || q.programs.length || q.provinces.length, aboutStudents = subject || q.classNames.length || q.gender || q.status || q.by;
  if (!text.trim()) q.reason = "empty";
  else if (closed) q.reason = closed;
  // "Weather in Phnom Penh" names a province, but asks about something else.
  else if (!aboutStudents && (q.unknown.length || !(place || counting))) q.reason = smallTalk && !q.unknown.length ? "greeting" : "unrelated";
  // "How many students have a car" is not a question about all students.
  else if (subject && q.unknown.length && !place && !q.classNames.length && !q.gender && !q.status && !q.by) q.reason = "unrelated";
  return q;
}

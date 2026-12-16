import type { Prisma } from "@/generated/prisma/client";
import { understand, type AskedStatus, type GroupBy, type Question } from "@/lib/ask";
import { NOT_RECORDED, STATUS } from "@/lib/labels";
import { followUps } from "@/lib/suggest";
import { protect, type Count } from "@/lib/small-groups";
import { can, getCurrentUser } from "../auth";
import { today } from "../dates";
import { db } from "../db";
import { notFound } from "../errors";
import { rateLimit } from "../rate-limit";
import { getSchool } from "./admin";
import { activeAcademicYear } from "./analytics";

/**
 * What visitors may see without signing in. Everything here returns counts: no query in this file
 * selects a name, code, contact or any other detail of a student.
 */
export async function canExplore() {
  if ((await getSchool()).publicPage) return true;
  const user = await getCurrentUser();
  return Boolean(user && !user.mustChangePassword && can(user, "students.view_all"));
}

export async function guardPublic(ip: string) {
  // Without a trusted proxy all visitors share one counter, so its limit is higher.
  await rateLimit(`public:${ip}`, ip === "direct" ? 1200 : 90, 60);
  if (!(await canExplore())) throw notFound("Page");
}

/** The words a question can contain. */
async function vocabulary() {
  const [programs, provinces, classes] = await Promise.all([
    db.program.findMany({ orderBy: { code: "asc" }, select: { code: true, name: true, nameKm: true } }), db.province.findMany({ orderBy: { code: "asc" }, select: { code: true, nameEn: true, nameKm: true } }),
    db.class.findMany({ distinct: ["name"], select: { name: true } }),
  ]);
  return { programs, provinces, classNames: classes.map((c) => c.name) };
}

export async function exploreInfo() {
  const [school, generations, programs, words] = await Promise.all([
    getSchool(),
    db.generation.findMany({ orderBy: { graduationYear: "desc" }, select: { id: true, name: true, graduationYear: true, _count: { select: { students: { where: { archivedAt: null } } } } } }),
    db.program.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    vocabulary(),
  ]);
  const used = generations.filter((g) => g._count.students), year = new Date().getFullYear();
  const example = (used.find((g) => g.graduationYear <= year) ?? used[0])?.graduationYear ?? year;
  return {
    name: school.name, nameKm: school.nameKm, hasLogo: Boolean(school.logoKey), programs,
    generations: used.map(({ id, name, graduationYear }) => ({ id, name, year: graduationYear })), words,
    examples: [
      `${example} how many male and female students in each class`, "How many students are studying now?", `Female students in generation ${example} by province`,
      ...(programs[0] ? [`${programs[0].code} students by generation`] : []), `ឆ្នាំ ${example} មាននិស្សិតស្រីប៉ុន្មាននាក់`,
    ],
  };
}
export type ExploreInfo = Awaited<ReturnType<typeof exploreInfo>>;

const tally = (genders: (string | null)[]): Count => ({ total: genders.length, male: genders.filter((g) => g === "MALE").length, female: genders.filter((g) => g === "FEMALE").length });

export async function publicMap(filter: { generationId?: string; programId?: string }) {
  const [rows, provinces] = await Promise.all([
    db.student.findMany({ where: { archivedAt: null, ...filter }, select: { gender: true, addresses: { where: { type: "PERMANENT" }, select: { provinceCode: true } } } }),
    db.province.findMany({ orderBy: { code: "asc" }, select: { code: true, nameEn: true, nameKm: true } }),
  ]);
  const groups = Map.groupBy(rows, (r) => r.addresses[0]?.provinceCode ?? "");
  const { whole, rows: shown } = protect(tally(rows.map((r) => r.gender)), [...provinces, { code: "", nameEn: NOT_RECORDED, nameKm: "" }].map((p) => ({ ...p, ...tally((groups.get(p.code) ?? []).map((r) => r.gender)) })));
  return { total: whole.total, unrecorded: shown.at(-1)!.total, provinces: shown.slice(0, -1) };
}
export type PublicMap = Awaited<ReturnType<typeof publicMap>>;

const STATUS_WORDS: Record<AskedStatus, string> = { ACTIVE: "Studying", GRADUATED: "Graduated", DROPPED_OUT: "Dropped out", SUSPENDED: "Suspended", TRANSFERRED: "Transferred", WITHDRAWN: "Withdrawn" };
const span = (from: number, to: number) => (from === to ? String(from) : `${from}–${to}`);

type Row = { key: string; label: string; sort: string };

export async function ask(text: string, as?: "generation" | "academic") {
  const [words, generations] = await Promise.all([vocabulary(), db.generation.findMany({ where: { students: { some: { archivedAt: null } } }, select: { graduationYear: true } })]);
  const { provinces } = words, q: Question = understand(text, words);
  if (q.reason) return { understood: false as const, reason: q.reason, unknown: q.unknown };

  const notes: string[] = [];
  let years = q.years, other: { as: "generation" | "academic"; label: string } | null = null;
  if (years?.bare) {
    // "2026" alone means the generation of 2026, unless only a school year of that number exists.
    const range = { gte: years.from, lte: years.to };
    const [gens, acads] = await Promise.all([db.generation.count({ where: { graduationYear: range } }), db.academicYear.count({ where: { year: range } })]);
    const kind = as ?? (!gens && acads ? "academic" : "generation");
    years = { ...years, kind };
    if (kind === "generation" && acads) other = { as: "academic", label: `Students studying in school year ${span(years.from, years.to)}` };
    if (kind === "academic" && gens) other = { as: "generation", label: `Generation ${span(years.from, years.to)}` };
  }
  const classQuestion = q.by === "class" || q.classNames.length > 0;
  if (!years && (q.yearLevel || classQuestion)) {
    const now = await activeAcademicYear();
    if (now) { years = { kind: "academic", from: now.year, to: now.year, bare: false }; notes.push("No year was given, so this is the current school year."); }
  }

  const range = years && { gte: years.from, lte: years.to };
  const academic = years?.kind === "academic";
  const generation: Prisma.GenerationWhereInput = years?.kind === "generation" ? { graduationYear: range! } : years?.kind === "intake" ? { intakeYear: range! } : {};
  const yearWhere: Prisma.GenerationYearWhereInput = { yearLevel: q.yearLevel ?? undefined, ...(academic ? { academicYear: { year: range! } } : {}) };
  const classWhere: Prisma.ClassWhereInput = { generationYear: yearWhere, ...(q.classNames.length ? { name: { in: q.classNames } } : {}) };
  const enrolled = { status: { in: ["ACTIVE", "COMPLETED"] as ("ACTIVE" | "COMPLETED")[] }, class: classWhere };
  let status = q.status;
  // The running school year shows who is studying now; past years show everyone who took part.
  if (academic && !status && (await db.academicYear.count({ where: { year: range!, endDate: { gte: today() }, startDate: { lte: today() } } }))) status = "ACTIVE";

  const students = await db.student.findMany({
    where: {
      archivedAt: null, status: status ?? undefined,
      generation: { ...generation, ...(academic ? { years: { some: yearWhere } } : {}) },
      ...(q.programs.length ? { program: { code: { in: q.programs } } } : {}),
      ...(q.provinces.length ? { addresses: { some: { type: "PERMANENT", provinceCode: { in: q.provinces } } } } : {}),
      ...(q.classNames.length || (q.yearLevel && !academic) ? { enrollments: { some: enrolled } } : {}),
    },
    select: {
      gender: true, status: true, generation: { select: { name: true, graduationYear: true } }, program: { select: { code: true, name: true } },
      addresses: { where: { type: "PERMANENT" }, select: { province: { select: { code: true, nameEn: true } } } },
      enrollments: { where: classQuestion ? enrolled : { id: { in: [] } }, select: { class: { select: { id: true, name: true, program: { select: { code: true } }, generationYear: { select: { yearLevel: true, generation: { select: { name: true, graduationYear: true } } } } } } } },
    },
  });
  type Student = (typeof students)[number];

  const manyYears = years !== null && years.from !== years.to;
  const by: GroupBy | null = q.by === "gender" ? null : q.by ?? (q.classNames.length ? "class" : q.provinces.length > 1 ? "province" : manyYears ? "generation" : q.programs.length === 1 ? null : "program");
  const severalGenerations = new Set(students.map((s) => s.generation.graduationYear)).size > 1;
  const rowsOf = (s: Student): Row[] => {
    const none = { key: "", label: NOT_RECORDED, sort: "~" };
    switch (by) {
      case "generation": return [{ key: s.generation.name, label: s.generation.name, sort: String(s.generation.graduationYear) }];
      case "program": return [s.program ? { key: s.program.code, label: s.program.name === s.program.code ? s.program.code : `${s.program.code} – ${s.program.name}`, sort: s.program.code } : none];
      case "province": { const p = s.addresses[0]?.province; return [p ? { key: p.code, label: p.nameEn, sort: "" } : none]; }
      case "status": return [{ key: s.status, label: STATUS[s.status], sort: String(Object.keys(STATUS).indexOf(s.status)) }];
      case "class": {
        const list = s.enrollments.map(({ class: c }) => {
          const g = c.generationYear;
          const label = [severalGenerations && g.generation.name, `Year ${g.yearLevel}`, `${c.program.code} ${c.name}`].filter(Boolean).join(" · ");
          return { key: c.id, label, sort: `${g.generation.graduationYear} ${g.yearLevel} ${c.program.code} ${c.name}` };
        });
        return list.length ? [...new Map(list.map((r) => [r.key, r])).values()] : [{ ...none, label: "No class recorded" }];
      }
      default: return [];
    }
  };
  const groups = new Map<string, Row & { genders: (string | null)[] }>();
  for (const s of students) for (const r of rowsOf(s)) {
    const g = groups.get(r.key);
    if (g) g.genders.push(s.gender); else groups.set(r.key, { ...r, genders: [s.gender] });
  }
  const counted = [...groups.values()].map(({ genders, ...r }) => ({ ...r, ...tally(genders) }))
    .sort((a, b) => Number(!a.key) - Number(!b.key) || a.sort.localeCompare(b.sort, "en", { numeric: true }) || b.total - a.total || a.label.localeCompare(b.label));

  // A home province or an outcome such as "dropped out" could point to one person when the group is very small.
  const personal = q.provinces.length > 0 || by === "province" || by === "status" || (q.status !== null && q.status !== "ACTIVE");
  const whole = tally(students.map((s) => s.gender));
  const safe = personal ? protect(whole, counted) : { whole: { ...whole, few: false }, rows: counted.map((r) => ({ ...r, few: false })) };

  // Hidden groups go last, by name, so that their order does not tell their size.
  const rows = [...safe.rows].sort((a, b) => Number(a.few) - Number(b.few) || (a.few ? a.label.localeCompare(b.label) : 0))
    .map((r) => ({ label: r.label, total: r.total, male: r.male, female: r.female, few: r.few }));

  if (by === "class" && counted.reduce((n, r) => n + r.total, 0) > whole.total) notes.push("A student has a class in each study year, so the rows add up to more than the number of students.");
  if (rows.some((r) => r.few || r.male === null) || safe.whole.few || safe.whole.male === null) notes.push("Very small groups are hidden to protect privacy.");
  if (!students.length && years && years.kind !== "academic" && !(await db.generation.count({ where: generation }))) notes.push(`There is no generation for ${span(years.from, years.to)} in the system.`);
  if (!students.length && academic && !(await db.academicYear.count({ where: { year: range! } }))) notes.push(`School year ${span(years!.from, years!.to)} is not in the system.`);

  const scope = [
    years && (years.kind === "generation" ? `Generation ${span(years.from, years.to)}` : years.kind === "intake" ? `Started in ${span(years.from, years.to)}` : `School year ${span(years.from, years.to)}`),
    q.yearLevel && `Year ${q.yearLevel}`, ...q.programs, ...q.classNames.map((c) => `Class ${c}`),
    ...q.provinces.map((code) => `From ${provinces.find((p) => p.code === code)!.nameEn}`), status && STATUS_WORDS[status],
  ].filter((x): x is string => Boolean(x));
  return {
    understood: true as const, scope: scope.length ? scope : ["All students"], gender: q.gender, by, whole: safe.whole, rows, notes, other, next: followUps({ ...q, years }, by, words, generations.map((g) => g.graduationYear)), unknown: q.unknown,
  };
}
export type Answer = Awaited<ReturnType<typeof ask>>;

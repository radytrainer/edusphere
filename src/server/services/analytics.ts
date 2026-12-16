import type { Prisma } from "@/generated/prisma/client";
import { NONE, type StudentFilters } from "@/lib/filters";
import { GENDER, NOT_RECORDED, STATUS } from "@/lib/labels";
import { ageFrom, percent, todayISO } from "@/lib/utils";
import type { CurrentUser } from "../auth";
import { today } from "../dates";
import { db } from "../db";
import { buildStudentWhere } from "./student-query";

export const AGE_BANDS = [
  { label: "Under 18", min: 0, max: 17 }, { label: "18–20", min: 18, max: 20 }, { label: "21–23", min: 21, max: 23 }, { label: "24–26", min: 24, max: 26 },
  { label: "27–30", min: 27, max: 30 }, { label: "31–40", min: 31, max: 40 }, { label: "41+", min: 41, max: 120 },
] as const;

/** One small row per student. Every chart, map value and demographic report is a grouping of these. */
export async function loadFacts(where: Prisma.StudentWhereInput, basis: StudentFilters["provinceBasis"]) {
  const rows = await db.student.findMany({
    where,
    select: {
      id: true, gender: true, status: true, dateOfBirth: true, generationId: true, programId: true,
      addresses: { where: { type: basis }, select: { provinceCode: true, districtCode: true } },
    },
  });
  const now = todayISO();
  return rows.map(({ addresses, dateOfBirth, ...r }) => ({ ...r, age: ageFrom(dateOfBirth, now), province: addresses[0]?.provinceCode ?? null, district: addresses[0]?.districtCode ?? null }));
}
export type Fact = Awaited<ReturnType<typeof loadFacts>>[number];

export async function loadNames() {
  const [generations, programs, provinces, districts] = await Promise.all([
    db.generation.findMany({ orderBy: { intakeYear: "asc" }, select: { id: true, name: true, graduationYear: true } }),
    db.program.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    db.province.findMany({ orderBy: { code: "asc" }, select: { code: true, nameEn: true, nameKm: true } }),
    db.district.findMany({ orderBy: { code: "asc" }, select: { code: true, nameEn: true, nameKm: true, provinceCode: true } }),
  ]);
  return { generations, programs, provinces, districts };
}
type Names = Awaited<ReturnType<typeof loadNames>>;

export type Dimension = "generation" | "program" | "province" | "district" | "gender" | "status" | "age";
/** `filter` reproduces the group as a student list, for drill-down. */
export type Group = { key: string; label: string; filter: Record<string, string>; facts: Fact[] };

export function groupFacts(facts: Fact[], dimension: Dimension, names: Names): Group[] {
  const bucket = new Map<string, Fact[]>();
  const keyOf = (f: Fact): string | null => {
    switch (dimension) {
      case "generation": return f.generationId;
      case "program": return f.programId;
      case "province": return f.province;
      case "district": return f.district;
      case "gender": return f.gender;
      case "status": return f.status;
      case "age": return f.age === null ? null : (AGE_BANDS.find((b) => f.age! >= b.min && f.age! <= b.max)?.label ?? null);
    }
  };
  for (const f of facts) {
    const key = keyOf(f) ?? NONE;
    const list = bucket.get(key);
    if (list) list.push(f);
    else bucket.set(key, [f]);
  }
  const defs: { key: string; label: string; filter: Record<string, string> }[] = {
    generation: () => names.generations.map((g) => ({ key: g.id, label: g.name, filter: { generationId: g.id } })),
    program: () => names.programs.map((p) => ({ key: p.id, label: p.code, filter: { programId: p.id } })),
    province: () => names.provinces.map((p) => ({ key: p.code, label: p.nameEn, filter: { provinceCode: p.code } })),
    district: () => names.districts.map((d) => ({ key: d.code, label: d.nameEn, filter: { districtCode: d.code } })),
    gender: () => Object.entries(GENDER).map(([key, label]) => ({ key, label, filter: { gender: key } })),
    status: () => Object.entries(STATUS).map(([key, label]) => ({ key, label, filter: { status: key } })),
    age: () => AGE_BANDS.map((b) => ({ key: b.label, label: b.label, filter: { ageMin: String(b.min), ageMax: String(b.max) } })),
  }[dimension]();
  const paramKey = { generation: "generationId", program: "programId", province: "provinceCode", district: "districtCode", gender: "gender", status: "status", age: "" }[dimension];
  defs.push({ key: NONE, label: NOT_RECORDED, filter: paramKey ? { [paramKey]: NONE } : {} });
  return defs.flatMap((d) => (bucket.has(d.key) ? [{ ...d, facts: bucket.get(d.key)! }] : []));
}

export const countIf = (facts: Fact[], test: (f: Fact) => boolean) => facts.reduce((n, f) => n + (test(f) ? 1 : 0), 0);
export const split = (facts: Fact[]) => ({ total: facts.length, male: countIf(facts, (f) => f.gender === "MALE"), female: countIf(facts, (f) => f.gender === "FEMALE") });
const tally = (groups: Group[]) => groups.map(({ facts, ...g }) => ({ ...g, ...split(facts) }));
const ranked = (groups: Group[]) => tally(groups).sort((a, b) => Number(a.key === NONE) - Number(b.key === NONE) || b.total - a.total);

/** The requested academic year, else the one running today, else the latest that has started. */
export async function activeAcademicYear(id?: string) {
  const include = { generations: { select: { generationId: true, yearLevel: true } } } as const;
  if (id) return db.academicYear.findUnique({ where: { id }, include });
  return (
    (await db.academicYear.findFirst({ where: { startDate: { lte: today() }, endDate: { gte: today() } }, orderBy: { startDate: "desc" }, include })) ??
    db.academicYear.findFirst({ where: { startDate: { lte: today() } }, orderBy: { startDate: "desc" }, include })
  );
}

export async function overview(filters: StudentFilters, user: CurrentUser) {
  const [facts, names, year] = await Promise.all([
    loadFacts(buildStudentWhere(filters, user), filters.provinceBasis), loadNames(), activeAcademicYear(filters.academicYearId),
  ]);
  const byGeneration = tally(groupFacts(facts, "generation", names)).map((g) => ({ ...g, graduationYear: names.generations.find((x) => x.id === g.key)!.graduationYear }));
  const levels = new Map(year?.generations.map((g) => [g.generationId, g.yearLevel]));
  // Past years show everyone who took part; the running year shows who is studying now.
  const running = Boolean(year && year.endDate >= today());
  const studying = facts.filter((f) => levels.has(f.generationId) && (!running || f.status === "ACTIVE"));
  const yearLevels = [...new Set(levels.values())].sort().map((level) => ({
    key: String(level), label: `Year ${level}`, ...split(studying.filter((f) => levels.get(f.generationId) === level)),
    filter: { academicYearId: year!.id, yearLevel: String(level), ...(running ? { status: "ACTIVE" } : {}) } as Record<string, string>,
  }));
  let cumulative = 0;
  return {
    totals: {
      ...split(facts), otherGender: countIf(facts, (f) => f.gender !== "MALE" && f.gender !== "FEMALE"),
      generations: byGeneration.length, programs: new Set(facts.map((f) => f.programId).filter(Boolean)).size,
      provinces: new Set(facts.map((f) => f.province).filter(Boolean)).size,
      studying: countIf(facts, (f) => f.status === "ACTIVE"), graduated: countIf(facts, (f) => f.status === "GRADUATED"), droppedOut: countIf(facts, (f) => f.status === "DROPPED_OUT"),
    },
    academicYear: year && { id: year.id, name: year.name },
    byGeneration,
    growth: byGeneration.map((g, i) => ({
      key: g.key, label: String(g.graduationYear), total: g.total, cumulative: (cumulative += g.total), filter: g.filter,
      change: i ? percent(g.total - byGeneration[i - 1].total, byGeneration[i - 1].total) : null,
    })),
    byGender: tally(groupFacts(facts, "gender", names)),
    byStatus: tally(groupFacts(facts, "status", names)),
    byProgram: ranked(groupFacts(facts, "program", names)),
    byProvince: ranked(groupFacts(facts, "province", names)),
    byDistrict: ranked(groupFacts(facts, "district", names)).map((d) => ({ ...d, province: names.provinces.find((p) => p.code === d.key.slice(0, 2))?.nameEn ?? null })),
    byAge: tally(groupFacts(facts, "age", names)),
    yearLevels,
  };
}
export type Overview = Awaited<ReturnType<typeof overview>>;

/** Province totals for the choropleth. The province filter is ignored, since the map shows all 25. */
export async function mapData(filters: StudentFilters, user: CurrentUser) {
  const [facts, provinces] = await Promise.all([
    loadFacts(buildStudentWhere({ ...filters, provinceCode: undefined, districtCode: undefined }, user), filters.provinceBasis),
    db.province.findMany({ orderBy: { code: "asc" }, select: { code: true, nameEn: true, nameKm: true } }),
  ]);
  const byCode = Map.groupBy(facts, (f) => f.province);
  return {
    total: facts.length,
    unrecorded: byCode.get(null)?.length ?? 0,
    provinces: provinces.map((p) => {
      const counts = split(byCode.get(p.code) ?? []);
      return { ...p, ...counts, share: percent(counts.total, facts.length) };
    }),
  };
}
export type MapData = Awaited<ReturnType<typeof mapData>>;

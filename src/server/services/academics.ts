import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type {
  academicYearSchema, classSchema, classUpdateSchema, courseSchema, generationSchema, gradingSchema, offeringSchema, programSchema, termSchema,
} from "@/lib/schemas";
import { audit, diff, type Actor } from "../audit";
import { can, type CurrentUser } from "../auth";
import { toDate } from "../dates";
import { db, type Tx } from "../db";
import { badRequest, conflict, notFound } from "../errors";
import { datesFor, findOverlap, moveDay, spreadDates, yearName, type YearDates } from "@/lib/school-year";
import { fmtDate, todayISO } from "@/lib/utils";
import { studentScope } from "./student-query";

type Out<T extends z.ZodType> = z.output<T>;

// ───────────── Generations ─────────────
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const knownYears = async (tx: Tx = db): Promise<YearDates[]> =>
  (await tx.academicYear.findMany({ select: { year: true, startDate: true, endDate: true } })).map((y) => ({ year: y.year, startDate: iso(y.startDate), endDate: iso(y.endDate) }));

/** Where a generation stands today, going by the real dates of its first and last academic year. */
export function generationPhase(known: YearDates[], intakeYear: number, duration: number): "PLANNED" | "ACTIVE" | "COMPLETED" {
  if (datesFor(known, intakeYear + duration - 1).endDate < todayISO()) return "COMPLETED";
  return datesFor(known, intakeYear).startDate > todayISO() ? "PLANNED" : "ACTIVE";
}

/** One generation year per study year. Missing academic years copy the dates of the nearest recorded one. */
export async function syncGenerationYears(tx: Tx, generationId: string, intakeYear: number, duration: number) {
  const existing = await tx.generationYear.findMany({ where: { generationId }, include: { _count: { select: { classes: true, offerings: true } } } });
  for (const gy of existing.filter((y) => y.yearLevel > duration)) {
    if (gy._count.classes || gy._count.offerings)
      throw conflict(`Year ${gy.yearLevel} already has classes or courses, so the duration cannot be shortened`, { durationYears: "Study years are in use" });
    await tx.generationYear.delete({ where: { id: gy.id } });
  }
  for (let level = 1; level <= duration; level++) {
    if (existing.some((y) => y.yearLevel === level)) continue;
    const year = intakeYear + level - 1;
    const dates = datesFor(await knownYears(tx), year);
    const academicYear = await tx.academicYear.upsert({
      where: { year }, update: {}, create: { year, name: yearName(dates), startDate: toDate(dates.startDate)!, endDate: toDate(dates.endDate)! },
    });
    await tx.generationYear.create({ data: { generationId, academicYearId: academicYear.id, yearLevel: level } });
  }
}

/** A generation is called by the year it graduates: 2005 to 2007 is Generation 2007. */
const generationName = (graduationYear: number) => `Generation ${graduationYear}`;

async function freeGraduationYear(tx: Tx, input: { intakeYear: number; durationYears: number }, id?: string) {
  const graduationYear = input.intakeYear + input.durationYears;
  const taken = await tx.generation.findFirst({ where: { OR: [{ intakeYear: input.intakeYear }, { graduationYear }], NOT: { id } }, select: { name: true, intakeYear: true } });
  if (taken) throw conflict(`${taken.name} already ${taken.intakeYear === input.intakeYear ? `started in ${input.intakeYear}` : `graduates in ${graduationYear}`}`, { intakeYear: "Already exists" });
  return graduationYear;
}

export async function createGenerationTx(tx: Tx, input: Out<typeof generationSchema>, actor: Actor) {
  const graduationYear = await freeGraduationYear(tx, input);
  const generation = await tx.generation.create({ data: { ...input, graduationYear, name: input.name ?? generationName(graduationYear) } });
  await syncGenerationYears(tx, generation.id, input.intakeYear, input.durationYears);
  await audit(tx, actor, "create", "generation", generation.id, { name: generation.name });
  return generation;
}
export const createGeneration = (input: Out<typeof generationSchema>, user: CurrentUser) => db.$transaction((tx) => createGenerationTx(tx, input, user));

export function updateGeneration(id: string, input: Out<typeof generationSchema>, user: CurrentUser) {
  return db.$transaction(async (tx) => {
    const before = await tx.generation.findUnique({ where: { id }, include: { _count: { select: { students: true } } } });
    if (!before) throw notFound("Generation");
    if (before.intakeYear !== input.intakeYear) {
      if (before._count.students) throw conflict("The intake year cannot change once students are registered", { intakeYear: "Students are already registered" });
      const used = await tx.generationYear.count({ where: { generationId: id, OR: [{ classes: { some: {} } }, { offerings: { some: {} } }] } });
      if (used) throw conflict("The intake year cannot change once classes or courses exist", { intakeYear: "Classes or courses exist" });
      await tx.generationYear.deleteMany({ where: { generationId: id } });
    }
    const graduationYear = await freeGraduationYear(tx, input, id);
    // An automatic name follows the graduation year; a name someone typed is kept.
    const name = input.name && input.name !== generationName(before.graduationYear) ? input.name : generationName(graduationYear);
    const data = { ...input, graduationYear, name };
    await tx.generation.update({ where: { id }, data });
    await syncGenerationYears(tx, id, input.intakeYear, input.durationYears);
    await audit(tx, user, "update", "generation", id, diff(before, data));
  });
}

export function deleteGeneration(id: string, user: CurrentUser) {
  return db.$transaction(async (tx) => {
    const g = await tx.generation.findUnique({
      where: { id }, include: { _count: { select: { students: true } }, years: { include: { _count: { select: { classes: true, offerings: true } } } } },
    });
    if (!g) throw notFound("Generation");
    if (g._count.students) throw conflict(`This generation has ${g._count.students} student records and cannot be deleted`);
    if (g.years.some((y) => y._count.classes || y._count.offerings)) throw conflict("Remove this generation's classes and courses first");
    await tx.generation.delete({ where: { id } });
    await audit(tx, user, "delete", "generation", id, { name: g.name });
  });
}

const byLevel = { yearLevel: "asc" } as const;

export async function listGenerations(user: CurrentUser) {
  const visible: Prisma.StudentWhereInput = { AND: [studentScope(user), { archivedAt: null }] };
  const [generations, counts] = await Promise.all([
    db.generation.findMany({ orderBy: { intakeYear: "desc" }, include: { years: { orderBy: byLevel, include: { academicYear: true } } } }),
    db.student.groupBy({ by: ["generationId", "gender", "status"], where: visible, _count: { _all: true } }),
  ]);
  return generations.map((g) => {
    const own = counts.filter((c) => c.generationId === g.id);
    const sum = (test: (c: (typeof own)[number]) => boolean) => own.filter(test).reduce((s, c) => s + c._count._all, 0);
    return {
      ...g, total: sum(() => true), male: sum((c) => c.gender === "MALE"), female: sum((c) => c.gender === "FEMALE"),
      active: sum((c) => c.status === "ACTIVE"), graduated: sum((c) => c.status === "GRADUATED"), droppedOut: sum((c) => c.status === "DROPPED_OUT"),
    };
  });
}
export type GenerationRow = Awaited<ReturnType<typeof listGenerations>>[number];

export async function getGeneration(id: string, user: CurrentUser) {
  const [generation, stats] = await Promise.all([
    db.generation.findUnique({
      where: { id },
      include: {
        gradingScheme: { select: { id: true, name: true } },
        years: {
          orderBy: byLevel,
          include: {
            academicYear: true,
            classes: {
              orderBy: [{ program: { code: "asc" } }, { name: "asc" }],
              include: { program: true, _count: { select: { enrollments: { where: { status: { in: ["ACTIVE", "COMPLETED"] } } } } } },
            },
          },
        },
      },
    }),
    listGenerations(user),
  ]);
  const own = stats.find((g) => g.id === id);
  if (!generation || !own) throw notFound("Generation");
  return { ...generation, total: own.total, male: own.male, female: own.female, active: own.active, graduated: own.graduated, droppedOut: own.droppedOut };
}
export type GenerationDetail = Awaited<ReturnType<typeof getGeneration>>;

export async function setGenerationYear(id: string, academicYearId: string, user: CurrentUser) {
  const before = await db.generationYear.findUnique({ where: { id }, include: { _count: { select: { offerings: true } } } });
  if (!before) throw notFound("Generation year");
  if (before.academicYearId !== academicYearId && before._count.offerings)
    throw conflict("Courses are already planned in this year's terms, so its academic year cannot change");
  await db.generationYear.update({ where: { id }, data: { academicYearId } });
  await audit(null, user, "update", "generation", before.generationId, { [`year${before.yearLevel}`]: { from: before.academicYearId, to: academicYearId } });
}

// ───────────── Programs & classes ─────────────
export async function listPrograms(user: CurrentUser) {
  const scope = studentScope(user);
  return db.program.findMany({
    orderBy: [{ archivedAt: { sort: "asc", nulls: "first" } }, { code: "asc" }],
    include: { _count: { select: { classes: true, students: { where: { AND: [scope, { archivedAt: null }] } } } } },
  });
}
export type ProgramRow = Awaited<ReturnType<typeof listPrograms>>[number];

const classInclude = {
  program: true,
  generationYear: { include: { generation: { select: { id: true, name: true, graduationYear: true } }, academicYear: true } },
  staff: { include: { user: { select: { id: true, name: true } } } },
} satisfies Prisma.ClassInclude;

const assignedOnly = (user: CurrentUser): Prisma.ClassWhereInput => (can(user, "students.view_all") ? {} : { staff: { some: { userId: user.id } } });

export function listClasses(user: CurrentUser, where: Prisma.ClassWhereInput) {
  return db.class.findMany({
    where: { AND: [where, assignedOnly(user)] },
    orderBy: [{ generationYear: { generation: { intakeYear: "desc" } } }, { generationYear: { yearLevel: "desc" } }, { program: { code: "asc" } }, { name: "asc" }],
    include: { ...classInclude, _count: { select: { enrollments: { where: { status: { in: ["ACTIVE", "COMPLETED"] } } } } } },
  });
}
export type ClassRow = Awaited<ReturnType<typeof listClasses>>[number];

export async function getClass(id: string, user: CurrentUser) {
  const found = await db.class.findFirst({
    where: { AND: [{ id }, assignedOnly(user)] },
    include: {
      ...classInclude,
      enrollments: {
        orderBy: [{ student: { lastNameEn: "asc" } }, { student: { studentCode: "asc" } }],
        include: {
          student: { select: { id: true, studentCode: true, firstNameEn: true, lastNameEn: true, firstNameKm: true, lastNameKm: true, gender: true, dateOfBirth: true, status: true } },
        },
      },
    },
  });
  if (!found) throw notFound("Class");
  return found;
}
export type ClassDetail = Awaited<ReturnType<typeof getClass>>;

export async function createClass(input: Out<typeof classSchema>, user: CurrentUser) {
  const program = await db.program.findUnique({ where: { id: input.programId } });
  if (!program || program.archivedAt) throw badRequest("This program is archived", { programId: "Choose an active program" });
  return db.$transaction(async (tx) => {
    const created = await tx.class.create({ data: input });
    await audit(tx, user, "create", "class", created.id, { name: input.name, program: program.code });
    return created;
  });
}
export async function updateClass(id: string, input: Out<typeof classUpdateSchema>, user: CurrentUser) {
  const before = await db.class.findUnique({ where: { id }, include: { _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } } });
  if (!before) throw notFound("Class");
  if (input.capacity && input.capacity < before._count.enrollments)
    throw conflict(`This class already has ${before._count.enrollments} students`, { capacity: "Below the current number of students" });
  await db.class.update({ where: { id }, data: input });
  await audit(null, user, "update", "class", id, diff(before, input));
}
/** Deletes an unused class. One with enrollment history is archived instead. */
export async function removeClass(id: string, user: CurrentUser) {
  const before = await db.class.findUnique({ where: { id }, include: { enrollments: { select: { status: true } } } });
  if (!before) throw notFound("Class");
  if (before.enrollments.some((e) => e.status === "ACTIVE")) throw conflict("This class still has active students. Transfer them first.");
  const archive = before.enrollments.length > 0;
  if (archive) await db.class.update({ where: { id }, data: { archivedAt: new Date() } });
  else await db.class.delete({ where: { id } });
  await audit(null, user, archive ? "archive" : "delete", "class", id, { name: before.name });
  return { archived: archive };
}
export async function setClassStaff(classId: string, userIds: string[], user: CurrentUser) {
  await db.$transaction(async (tx) => {
    const before = await tx.classStaff.findMany({ where: { classId } });
    await tx.classStaff.deleteMany({ where: { classId } });
    await tx.classStaff.createMany({ data: userIds.map((userId) => ({ classId, userId })) });
    await audit(tx, user, "assign_staff", "class", classId, { staff: { from: before.map((s) => s.userId), to: userIds } });
  });
}

// ───────────── Simple reference records ─────────────
export async function createProgram(input: Out<typeof programSchema>, user: CurrentUser) {
  const row = await db.program.create({ data: input });
  await audit(null, user, "create", "program", row.id, { code: row.code });
  return row;
}
export async function updateProgram(id: string, input: Out<typeof programSchema>, user: CurrentUser) {
  const before = await db.program.findUniqueOrThrow({ where: { id } });
  await db.program.update({ where: { id }, data: input });
  await audit(null, user, "update", "program", id, diff(before, input));
}
export async function archiveProgram(id: string, archived: boolean, user: CurrentUser) {
  await db.program.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  await audit(null, user, archived ? "archive" : "restore", "program", id);
}

export const listAcademicYears = () =>
  db.academicYear.findMany({
    orderBy: { year: "desc" },
    include: { terms: { orderBy: { sequence: "asc" } }, generations: { orderBy: byLevel, include: { generation: { select: { id: true, name: true } } } } },
  });
export type AcademicYearRow = Awaited<ReturnType<typeof listAcademicYears>>[number];

export async function saveAcademicYear(id: string | null, input: Out<typeof academicYearSchema>, user: CurrentUser) {
  return db.$transaction(async (tx) => {
    // One change at a time, because each is checked against its neighbours.
    await tx.$queryRaw`SELECT id FROM academic_years ORDER BY id FOR UPDATE`;
    const rows = await tx.academicYear.findMany({ include: { terms: true } });
    const before = id ? rows.find((r) => r.id === id) : undefined;
    if (id && !before) throw notFound("Academic year");
    if (rows.some((r) => r.year === input.year && r.id !== id)) throw conflict(`Academic year ${input.year} already exists`, { year: "Already exists" });
    const datesOf = (r: (typeof rows)[number]): YearDates => ({ year: r.year, startDate: iso(r.startDate), endDate: iso(r.endDate) });
    const others = rows.filter((r) => r.id !== id).map(datesOf);
    const changed = spreadDates(others, { year: input.year, startDate: input.startDate, endDate: input.endDate }, input.applyTo);
    const touched = new Set(changed.map((c) => c.year));
    const overlap = findOverlap([...changed, ...others.filter((o) => !touched.has(o.year))]);
    if (overlap && overlap.some((o) => touched.has(o.year))) {
      const [a, b] = overlap, show = (y: YearDates) => `${yearName(y)} (${fmtDate(y.startDate)} – ${fmtDate(y.endDate)})`;
      throw conflict(`${show(a)} and ${show(b)} overlap. Apply the dates to more years, or correct the other year first.`, { [a.year === input.year ? "endDate" : "startDate"]: "Overlaps another academic year" });
    }

    let savedId = id, movedTerms = 0;
    for (const dates of changed) {
      const row = dates.year === input.year ? before : rows.find((r) => r.year === dates.year)!;
      const own = dates.year === input.year ? input.name : row!.name;
      // Automatic names follow the dates; a name someone typed is kept.
      const name = own && !(row && own === yearName(datesOf(row))) ? own : yearName(dates);
      const data = { year: dates.year, name, startDate: toDate(dates.startDate)!, endDate: toDate(dates.endDate)! };
      if (!row) { savedId = (await tx.academicYear.create({ data })).id; await audit(tx, user, "create", "academic_year", savedId, { name, startDate: dates.startDate, endDate: dates.endDate }); continue; }
      await tx.academicYear.update({ where: { id: row.id }, data });
      // Term dates that no longer fit keep their relative place in the year.
      const day = (d: Date | null) => d && iso(d), fits = (d: string | null) => !d || (d >= dates.startDate && d <= dates.endDate);
      if (row.terms.some((t) => !fits(day(t.startDate)) || !fits(day(t.endDate))))
        for (const t of row.terms) {
          const move = (d: Date | null) => d && toDate(moveDay(iso(d), datesOf(row), dates));
          await tx.term.update({ where: { id: t.id }, data: { startDate: move(t.startDate), endDate: move(t.endDate) } });
          movedTerms++;
        }
      const changes = diff(datesOf(row), dates);
      if (Object.keys(changes).length || name !== row.name) await audit(tx, user, "update", "academic_year", row.id, { ...changes, ...(name !== row.name ? { name: { from: row.name, to: name } } : {}) });
    }
    return { id: savedId!, updatedYears: changed.length, movedTerms };
  }, { timeout: 30_000 });
}
export async function saveTerm(id: string | null, input: Out<typeof termSchema>, user: CurrentUser) {
  const data = { ...input, startDate: toDate(input.startDate), endDate: toDate(input.endDate) };
  const year = await db.academicYear.findUniqueOrThrow({ where: { id: input.academicYearId } });
  for (const key of ["startDate", "endDate"] as const)
    if (data[key] && (data[key] < year.startDate || data[key] > year.endDate))
      throw badRequest(`The academic year runs from ${fmtDate(iso(year.startDate))} to ${fmtDate(iso(year.endDate))}`, { [key]: "Outside the academic year" });
  if (id) {
    const before = await db.term.findUniqueOrThrow({ where: { id }, include: { _count: { select: { offerings: true } } } });
    if (before._count.offerings && before.academicYearId !== input.academicYearId)
      throw conflict("Courses are planned in this term, so it cannot move to another academic year");
  }
  const row = id ? await db.term.update({ where: { id }, data }) : await db.term.create({ data });
  await audit(null, user, id ? "update" : "create", "term", row.id, input);
  return row;
}
/** Foreign keys block deletion while the record is in use. */
export async function deleteReference(kind: "academicYear" | "term", id: string, user: CurrentUser) {
  if (kind === "term") await db.term.delete({ where: { id } });
  else await db.academicYear.delete({ where: { id } });
  await audit(null, user, "delete", kind === "term" ? "term" : "academic_year", id);
}

export const listCourses = () =>
  db.course.findMany({ orderBy: [{ archivedAt: { sort: "asc", nulls: "first" } }, { code: "asc" }], include: { _count: { select: { offerings: true } } } });
export type CourseRow = Awaited<ReturnType<typeof listCourses>>[number];

export async function saveCourse(id: string | null, input: Out<typeof courseSchema>, user: CurrentUser) {
  const row = id ? await db.course.update({ where: { id }, data: input }) : await db.course.create({ data: input });
  await audit(null, user, id ? "update" : "create", "course", row.id, input);
  return row;
}
export async function archiveCourse(id: string, archived: boolean, user: CurrentUser) {
  await db.course.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  await audit(null, user, archived ? "archive" : "restore", "course", id);
}

// ───────────── Curriculum ─────────────
export const offeringInclude = {
  course: true, program: true, term: true,
  generationYear: { include: { generation: { select: { id: true, name: true, graduationYear: true } }, academicYear: true } },
  assessments: { orderBy: { sequence: "asc" } },
} satisfies Prisma.CourseOfferingInclude;

export const listOfferings = (where: Prisma.CourseOfferingWhereInput) =>
  db.courseOffering.findMany({
    where, include: offeringInclude,
    orderBy: [{ generationYear: { yearLevel: "asc" } }, { term: { sequence: "asc" } }, { course: { code: "asc" } }],
  });
export type OfferingRow = Awaited<ReturnType<typeof listOfferings>>[number];

export async function saveOffering(id: string | null, input: Out<typeof offeringSchema>, user: CurrentUser) {
  const { assessments, ...data } = input;
  return db.$transaction(async (tx) => {
    const gy = await tx.generationYear.findUnique({ where: { id: data.generationYearId } });
    const term = await tx.term.findUnique({ where: { id: data.termId } });
    if (!gy || !term || gy.academicYearId !== term.academicYearId)
      throw badRequest("The term belongs to another academic year", { termId: "Choose a term in this study year's academic year" });
    if (!id) {
      const row = await tx.courseOffering.create({
        data: { ...data, assessments: { create: assessments.map(({ name, weight, maxScore }, i) => ({ name, weight, maxScore, sequence: i + 1 })) } },
      });
      await audit(tx, user, "create", "course_offering", row.id, input);
      return { id: row.id };
    }
    const before = await tx.assessment.findMany({ where: { offeringId: id }, include: { results: { orderBy: { score: "desc" }, take: 1 } } });
    const keep = new Set(assessments.map((a) => a.id).filter(Boolean));
    for (const old of before.filter((a) => !keep.has(a.id))) {
      if (old.results.length) throw conflict(`"${old.name}" already has scores and cannot be removed`);
      await tx.assessment.delete({ where: { id: old.id } });
    }
    for (const [i, a] of assessments.entries()) {
      const values = { name: a.name, weight: a.weight, maxScore: a.maxScore, sequence: i + 1 };
      const old = before.find((b) => b.id === a.id);
      if (a.id && !old) throw badRequest("Unknown assessment");
      if (old?.results[0] && Number(old.results[0].score) > a.maxScore) throw conflict(`"${a.name}" already has a score above ${a.maxScore}`);
      if (old) await tx.assessment.update({ where: { id: old.id }, data: values });
      else await tx.assessment.create({ data: { ...values, offeringId: id } });
    }
    await tx.courseOffering.update({ where: { id }, data });
    await audit(tx, user, "update", "course_offering", id, input);
    return { id };
  });
}
export async function deleteOffering(id: string, user: CurrentUser) {
  if (await db.studentResult.count({ where: { assessment: { offeringId: id } } })) throw conflict("This course already has student scores and cannot be removed");
  await db.courseOffering.delete({ where: { id } });
  await audit(null, user, "delete", "course_offering", id);
}

// ───────────── Grading ─────────────
export const listSchemes = () =>
  db.gradingScheme.findMany({ orderBy: [{ isDefault: "desc" }, { name: "asc" }], include: { rules: { orderBy: { minPercent: "desc" } }, _count: { select: { generations: true } } } });
export type SchemeRow = Awaited<ReturnType<typeof listSchemes>>[number];

export async function saveScheme(id: string | null, input: Out<typeof gradingSchema>, user: CurrentUser) {
  const { rules, ...data } = input;
  return db.$transaction(async (tx) => {
    const current = await tx.gradingScheme.findFirst({ where: { isDefault: true } });
    if (current && current.id === id && !data.isDefault)
      throw badRequest("One scheme must be the default. Make another scheme the default instead.", { isDefault: "This is the default scheme" });
    if (data.isDefault) await tx.gradingScheme.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
    else if (!current) data.isDefault = true;
    if (id) await tx.gradeRule.deleteMany({ where: { schemeId: id } });
    const row = id
      ? await tx.gradingScheme.update({ where: { id }, data: { ...data, rules: { create: rules } } })
      : await tx.gradingScheme.create({ data: { ...data, rules: { create: rules } } });
    await audit(tx, user, id ? "update" : "create", "grading_scheme", row.id, input);
    return row;
  });
}

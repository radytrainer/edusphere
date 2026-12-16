import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { finalPercent, gpa, gradeFor, mean, type Scheme } from "@/lib/grading";
import type { scoresSchema } from "@/lib/schemas";
import { audit } from "../audit";
import type { CurrentUser } from "../auth";
import { db } from "../db";
import { badRequest, forbidden, notFound } from "../errors";
import { offeringInclude, type OfferingRow } from "./academics";
import { studentScope } from "./student-query";
import { assertStudentAccess } from "./students";

/** A generation keeps its own scheme; others follow the default. */
export async function schemeResolver() {
  const [schemes, generations] = await Promise.all([
    db.gradingScheme.findMany({ include: { rules: true } }),
    db.generation.findMany({ select: { id: true, gradingSchemeId: true } }),
  ]);
  const own = new Map(generations.map((g) => [g.id, g.gradingSchemeId]));
  const fallback = schemes.find((s) => s.isDefault);
  return (generationId: string): Scheme | null => {
    const s = schemes.find((x) => x.id === own.get(generationId)) ?? fallback;
    return s
      ? {
          name: s.name, passMark: Number(s.passMark),
          rules: s.rules.map((r) => ({ letter: r.letter, minPercent: Number(r.minPercent), gradePoint: Number(r.gradePoint), description: r.description })),
        }
      : null;
  };
}

const defs = (o: Pick<OfferingRow, "assessments">) => o.assessments.map((a) => ({ id: a.id, weight: Number(a.weight), maxScore: Number(a.maxScore) }));

/** Students following the course now, plus anyone who already has a score in it (e.g. changed program later). */
const gradebookWhere = (o: OfferingRow, user: CurrentUser): Prisma.StudentWhereInput => ({
  AND: [
    studentScope(user), { archivedAt: null },
    { OR: [{ generationId: o.generationYear.generationId, programId: o.programId }, { results: { some: { assessment: { offeringId: o.id } } } }] },
  ],
});

async function findOffering(id: string) {
  const offering = await db.courseOffering.findUnique({ where: { id }, include: offeringInclude });
  if (!offering) throw notFound("Course");
  return offering;
}

export async function gradebook(offeringId: string, classId: string | null, user: CurrentUser) {
  const offering = await findOffering(offeringId);
  const where = gradebookWhere(offering, user);
  const students = await db.student.findMany({
    where: classId ? { AND: [where, { enrollments: { some: { classId, status: { not: "TRANSFERRED" } } } }] } : where,
    orderBy: [{ lastNameEn: "asc" }, { firstNameEn: "asc" }, { studentCode: "asc" }],
    select: {
      id: true, studentCode: true, firstNameEn: true, lastNameEn: true, firstNameKm: true, lastNameKm: true, status: true,
      results: { where: { assessment: { offeringId } }, select: { assessmentId: true, score: true } },
    },
  });
  const scheme = (await schemeResolver())(offering.generationYear.generationId);
  return {
    offering, scheme,
    students: students.map(({ results, ...s }) => ({ ...s, scores: Object.fromEntries(results.map((r) => [r.assessmentId, Number(r.score)])) as Record<string, number> })),
  };
}
export type Gradebook = Awaited<ReturnType<typeof gradebook>>;

export async function saveScores(offeringId: string, { scores }: z.output<typeof scoresSchema>, user: CurrentUser) {
  const offering = await findOffering(offeringId);
  const assessments = new Map(offering.assessments.map((a) => [a.id, a]));
  for (const s of scores) {
    const a = assessments.get(s.assessmentId);
    if (!a) throw badRequest("Unknown assessment");
    if (s.score !== null && s.score > Number(a.maxScore)) throw badRequest(`${a.name}: the maximum score is ${Number(a.maxScore)}`);
  }
  const ids = [...new Set(scores.map((s) => s.studentId))];
  const allowed = await db.student.count({ where: { AND: [gradebookWhere(offering, user), { id: { in: ids } }] } });
  if (allowed !== ids.length) throw forbidden("Some of these students are not in this course or not assigned to you");

  await db.$transaction(async (tx) => {
    const before = await tx.studentResult.findMany({ where: { studentId: { in: ids }, assessment: { offeringId } } });
    const changes = new Map<string, Record<string, unknown>>();
    for (const { studentId, assessmentId, score } of scores) {
      const old = before.find((b) => b.studentId === studentId && b.assessmentId === assessmentId);
      const from = old ? Number(old.score) : null;
      if (from === score) continue;
      const where = { studentId_assessmentId: { studentId, assessmentId } };
      if (score === null) await tx.studentResult.delete({ where });
      else await tx.studentResult.upsert({ where, create: { studentId, assessmentId, score, enteredById: user.id }, update: { score, enteredById: user.id } });
      changes.set(studentId, { ...changes.get(studentId), [`${offering.course.code} ${assessments.get(assessmentId)!.name}`]: { from, to: score } });
    }
    for (const [studentId, change] of changes) await audit(tx, user, "score_update", "student", studentId, change);
  }, { timeout: 60_000 });
}

export async function transcript(studentId: string, user: CurrentUser) {
  await assertStudentAccess(studentId, user);
  const student = await db.student.findUniqueOrThrow({
    where: { id: studentId },
    select: {
      id: true, studentCode: true, firstNameEn: true, lastNameEn: true, firstNameKm: true, lastNameKm: true, dateOfBirth: true, gender: true, status: true,
      generation: { select: { id: true, name: true } }, program: { select: { code: true, name: true } },
    },
  });
  const offerings = await db.courseOffering.findMany({
    where: { assessments: { some: { results: { some: { studentId } } } } },
    include: { ...offeringInclude, assessments: { orderBy: { sequence: "asc" }, include: { results: { where: { studentId } } } } },
    orderBy: [{ generationYear: { yearLevel: "asc" } }, { term: { sequence: "asc" } }, { course: { code: "asc" } }],
  });
  const resolve = await schemeResolver();
  const courses = offerings.map((o) => {
    const scores: Record<string, number> = Object.fromEntries(o.assessments.flatMap((a) => (a.results[0] ? [[a.id, Number(a.results[0].score)]] : [])));
    const final = finalPercent(defs(o), scores)!;
    const scheme = resolve(o.generationYear.generationId);
    return {
      id: o.id, code: o.course.code, name: o.course.name, credits: Number(o.credits), term: o.term.name, yearLevel: o.generationYear.yearLevel,
      academicYear: o.generationYear.academicYear.name, percent: final.percent, complete: final.complete,
      grade: final.complete && scheme ? gradeFor(final.percent, scheme) : null,
      assessments: o.assessments.map((a) => ({ name: a.name, weight: Number(a.weight), maxScore: Number(a.maxScore), score: scores[a.id] ?? null })),
    };
  });
  const graded = courses.flatMap((c) => (c.grade ? [{ credits: c.credits, gradePoint: c.grade.gradePoint }] : []));
  return {
    student, courses, gpa: gpa(graded),
    creditsEarned: courses.filter((c) => c.grade?.passed).reduce((s, c) => s + c.credits, 0),
    average: mean(courses.filter((c) => c.complete).map((c) => c.percent)),
  };
}
export type Transcript = Awaited<ReturnType<typeof transcript>>;

/** Completed course results for the matching students. Basis of every performance report. */
export async function courseResults(where: Prisma.StudentWhereInput) {
  const [rows, resolve] = await Promise.all([
    db.studentResult.findMany({
      where: { student: where },
      select: {
        score: true, assessmentId: true, assessment: { select: { offeringId: true } },
        student: { select: { id: true, gender: true, enrollments: { where: { status: { in: ["ACTIVE", "COMPLETED"] } }, select: { class: { select: { id: true, name: true, generationYearId: true } } } } } },
      },
    }),
    schemeResolver(),
  ]);
  const offeringIds = [...new Set(rows.map((r) => r.assessment.offeringId))];
  const offerings = new Map((await listById(offeringIds)).map((o) => [o.id, o]));
  const grouped = new Map<string, { offeringId: string; student: (typeof rows)[number]["student"]; scores: Record<string, number> }>();
  for (const r of rows) {
    const key = `${r.student.id}:${r.assessment.offeringId}`;
    const entry = grouped.get(key) ?? { offeringId: r.assessment.offeringId, student: r.student, scores: {} };
    entry.scores[r.assessmentId] = Number(r.score);
    grouped.set(key, entry);
  }
  return [...grouped.values()].flatMap(({ offeringId, student, scores }) => {
    const offering = offerings.get(offeringId)!;
    const final = finalPercent(defs(offering), scores);
    const scheme = resolve(offering.generationYear.generationId);
    if (!final?.complete || !scheme) return [];
    const cls = student.enrollments.find((e) => e.class.generationYearId === offering.generationYearId)?.class ?? null;
    return [{ studentId: student.id, offering, class: cls, percent: final.percent, grade: gradeFor(final.percent, scheme) }];
  });
}
const listById = (ids: string[]) => db.courseOffering.findMany({ where: { id: { in: ids } }, include: offeringInclude });

import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { StudentFilters } from "@/lib/filters";
import type { employmentSchema, internshipSchema } from "@/lib/schemas";
import { audit, diff } from "../audit";
import { can, type CurrentUser } from "../auth";
import { toDate, today } from "../dates";
import { db } from "../db";
import { forbidden, notFound } from "../errors";
import { buildStudentWhere } from "./student-query";
import { assertStudentAccess } from "./students";

const student = {
  select: {
    id: true, studentCode: true, firstNameEn: true, lastNameEn: true, firstNameKm: true, lastNameKm: true,
    generation: { select: { name: true } }, program: { select: { code: true } },
  },
} as const;
type Page = { skip: number; take: number };

export async function listInternships(filters: StudentFilters, currentOnly: boolean, user: CurrentUser, page: Page) {
  const where: Prisma.InternshipWhereInput = {
    archivedAt: null, student: buildStudentWhere(filters, user),
    ...(currentOnly ? { startDate: { lte: today() }, OR: [{ endDate: null }, { endDate: { gte: today() } }] } : {}),
  };
  const [total, items] = await Promise.all([
    db.internship.count({ where }),
    db.internship.findMany({ where, include: { student }, orderBy: [{ startDate: { sort: "desc", nulls: "last" } }, { id: "asc" }], ...page }),
  ]);
  return { total, items };
}
export type InternshipRow = Awaited<ReturnType<typeof listInternships>>["items"][number];

export async function listEmployment(filters: StudentFilters, user: CurrentUser, page: Page) {
  const where: Prisma.EmploymentRecordWhereInput = {
    archivedAt: null, isCurrent: true, student: buildStudentWhere({ ...filters, employment: undefined }, user),
    ...(filters.employment?.length ? { status: { in: filters.employment as Prisma.EnumEmploymentStatusFilter["in"] & [] } } : {}),
  };
  const [total, items] = await Promise.all([
    db.employmentRecord.count({ where }),
    db.employmentRecord.findMany({
      where, include: { student }, omit: { salary: !can(user, "employment.view_salary") }, orderBy: [{ startDate: { sort: "desc", nulls: "last" } }, { id: "asc" }], ...page,
    }),
  ]);
  return { total, items };
}
export type EmploymentRow = Awaited<ReturnType<typeof listEmployment>>["items"][number];

export async function saveInternship(id: string | null, input: z.output<typeof internshipSchema>, user: CurrentUser) {
  await assertStudentAccess(input.studentId, user);
  const data = { ...input, startDate: toDate(input.startDate), endDate: toDate(input.endDate) };
  const before = id ? await db.internship.findFirst({ where: { id, studentId: input.studentId, archivedAt: null } }) : null;
  if (id && !before) throw notFound("Internship");
  const row = before ? await db.internship.update({ where: { id: before.id }, data }) : await db.internship.create({ data });
  await audit(null, user, before ? "internship_update" : "internship_add", "student", input.studentId, before ? diff(before, data) : { company: input.company });
  return { id: row.id };
}

export async function saveEmployment(id: string | null, input: z.output<typeof employmentSchema>, user: CurrentUser) {
  if (input.salary !== undefined && !can(user, "employment.view_salary")) throw forbidden("You cannot edit salaries");
  await assertStudentAccess(input.studentId, user);
  const data = { ...input, startDate: toDate(input.startDate) };
  return db.$transaction(async (tx) => {
    const before = id ? await tx.employmentRecord.findFirst({ where: { id, studentId: input.studentId, archivedAt: null } }) : null;
    if (id && !before) throw notFound("Employment record");
    // A new record becomes the current outcome; earlier ones stay as history.
    if (!before) await tx.employmentRecord.updateMany({ where: { studentId: input.studentId, isCurrent: true }, data: { isCurrent: false } });
    const row = before ? await tx.employmentRecord.update({ where: { id: before.id }, data }) : await tx.employmentRecord.create({ data });
    await audit(tx, user, before ? "employment_update" : "employment_add", "student", input.studentId, diff(before ?? {}, { status: input.status, company: input.company, position: input.position, salary: input.salary }));
    return { id: row.id };
  });
}

export async function archiveCareer(kind: "internship" | "employment", id: string, user: CurrentUser) {
  const row = kind === "internship" ? await db.internship.findUnique({ where: { id } }) : await db.employmentRecord.findUnique({ where: { id } });
  if (!row || row.archivedAt) throw notFound();
  await assertStudentAccess(row.studentId, user);
  await db.$transaction(async (tx) => {
    if (kind === "internship") await tx.internship.update({ where: { id }, data: { archivedAt: new Date() } });
    else {
      const removed = await tx.employmentRecord.update({ where: { id }, data: { archivedAt: new Date() } });
      const previous = removed.isCurrent && (await tx.employmentRecord.findFirst({ where: { studentId: row.studentId, archivedAt: null }, orderBy: { createdAt: "desc" } }));
      if (previous) await tx.employmentRecord.update({ where: { id: previous.id }, data: { isCurrent: true } });
    }
    await audit(tx, user, `${kind}_archive`, "student", row.studentId, { company: row.company });
  });
}

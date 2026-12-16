import type { z } from "zod";
import type { AddressType, EnrollmentStatus, Prisma, StudentStatus } from "@/generated/prisma/client";
import type { StudentFilters } from "@/lib/filters";
import type { AddressInput, bulkSchema, enrollSchema, statusChangeSchema, StudentInput } from "@/lib/schemas";
import { todayISO } from "@/lib/utils";
import { audit, diff, type Actor } from "../audit";
import { can, type CurrentUser } from "../auth";
import { toDate, today } from "../dates";
import { db, type Tx } from "../db";
import { AppError, badRequest, conflict, forbidden, notFound } from "../errors";
import { buildStudentWhere, studentScope } from "./student-query";

const locationName = { select: { code: true, nameEn: true, nameKm: true } } as const;
const classInclude = { include: { program: true, generationYear: { include: { academicYear: true } } } } as const;

const listSelect = {
  id: true, studentCode: true, firstNameEn: true, lastNameEn: true, firstNameKm: true, lastNameKm: true, gender: true,
  dateOfBirth: true, phone: true, email: true, status: true, photoKey: true, isHistorical: true, archivedAt: true,
  generation: { select: { id: true, name: true, graduationYear: true } },
  program: { select: { id: true, code: true, name: true } },
  addresses: { where: { type: "PERMANENT" }, select: { province: locationName, district: locationName } },
  enrollments: { where: { status: "ACTIVE" }, select: { class: { select: { id: true, name: true, generationYear: { select: { yearLevel: true } } } } } },
} satisfies Prisma.StudentSelect;

const SORTS: Record<string, (dir: Prisma.SortOrder) => Prisma.StudentOrderByWithRelationInput[]> = {
  code: (d) => [{ studentCode: d }],
  name: (d) => [{ lastNameEn: { sort: d, nulls: "last" } }, { firstNameEn: { sort: d, nulls: "last" } }, { studentCode: d }],
  generation: (d) => [{ generation: { intakeYear: d } }, { studentCode: d }],
  status: (d) => [{ status: d }, { studentCode: d }],
  dob: (d) => [{ dateOfBirth: { sort: d, nulls: "last" } }, { studentCode: d }],
  created: (d) => [{ createdAt: d }, { studentCode: d }],
};
export const studentOrder = (sort: string | null) => {
  const [key, dir] = (sort ?? "code:desc").split(":");
  return (SORTS[key] ?? SORTS.code)(dir === "asc" ? "asc" : "desc");
};

export async function listStudents(filters: StudentFilters, user: CurrentUser, page: { skip: number; take: number }, sort: string | null) {
  const where = buildStudentWhere(filters, user);
  const [total, rows] = await Promise.all([
    db.student.count({ where }),
    db.student.findMany({ where, select: listSelect, orderBy: studentOrder(sort), ...page }),
  ]);
  return { total, items: rows.map(({ photoKey, ...s }) => ({ ...s, hasPhoto: Boolean(photoKey) })) };
}
export type StudentListItem = Awaited<ReturnType<typeof listStudents>>["items"][number];

const scoped = (id: string, user: CurrentUser): Prisma.StudentWhereInput => ({ AND: [{ id }, studentScope(user)] });

/** Throws 404 rather than 403, so ids of out-of-scope students are not confirmed. */
export async function assertStudentAccess(id: string, user: CurrentUser) {
  const found = await db.student.findFirst({ where: scoped(id, user), select: { id: true } });
  if (!found) throw notFound("Student");
}

export async function getStudent(id: string, user: CurrentUser) {
  const careers = can(user, "careers.view"), documents = can(user, "students.view_documents"), salary = can(user, "employment.view_salary");
  const student = await db.student.findFirst({
    where: scoped(id, user),
    include: {
      generation: { select: { id: true, name: true, intakeYear: true, graduationYear: true, durationYears: true, status: true } },
      program: true,
      previousStudyProvince: locationName,
      addresses: { include: { province: locationName, district: locationName, commune: locationName, village: locationName } },
      family: can(user, "students.view_family"),
      statusHistory: { orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }] },
      enrollments: { orderBy: [{ startDate: "desc" }, { createdAt: "desc" }], include: { class: classInclude } },
      documents: documents
        ? { where: { archivedAt: null }, orderBy: { createdAt: "desc" }, select: { id: true, category: true, fileName: true, mimeType: true, size: true, createdAt: true } }
        : false,
      internships: careers ? { where: { archivedAt: null }, orderBy: { startDate: "desc" } } : false,
      employments: careers ? { where: { archivedAt: null }, orderBy: [{ isCurrent: "desc" }, { startDate: "desc" }], omit: { salary: !salary } } : false,
    },
  });
  if (!student) throw notFound("Student");
  const { photoKey, ...rest } = student;
  return { ...rest, hasPhoto: Boolean(photoKey) };
}
export type StudentDetail = Awaited<ReturnType<typeof getStudent>>;

export async function findDuplicates(input: Pick<StudentInput, "firstNameEn" | "lastNameEn" | "firstNameKm" | "lastNameKm" | "dateOfBirth">, tx: Tx = db) {
  if (!input.dateOfBirth) return [];
  const same = (v: string) => ({ equals: v, mode: "insensitive" as const });
  const names: Prisma.StudentWhereInput[] = [];
  if (input.firstNameEn && input.lastNameEn) names.push({ firstNameEn: same(input.firstNameEn), lastNameEn: same(input.lastNameEn) });
  if (input.firstNameKm && input.lastNameKm) names.push({ firstNameKm: input.firstNameKm, lastNameKm: input.lastNameKm });
  if (!names.length) return [];
  return tx.student.findMany({ where: { dateOfBirth: toDate(input.dateOfBirth), OR: names }, select: { id: true, studentCode: true }, take: 5 });
}

/** Atomic increment, so simultaneous registrations never receive the same code. */
async function nextStudentCode(tx: Tx, generationId: string) {
  for (;;) {
    const g = await tx.generation.update({
      where: { id: generationId }, data: { lastStudentSeq: { increment: 1 } }, select: { graduationYear: true, lastStudentSeq: true },
    });
    const code = `${g.graduationYear}-${String(g.lastStudentSeq).padStart(4, "0")}`;
    // Someone may have typed this code by hand or imported it.
    if (!(await tx.student.findUnique({ where: { studentCode: code }, select: { id: true } }))) return code;
  }
}

const ADDRESS_FIELDS: [keyof Pick<StudentInput, "birth" | "permanent" | "current">, AddressType][] = [["birth", "BIRTH"], ["permanent", "PERMANENT"], ["current", "CURRENT"]];
const hasValue = (o: object | null | undefined) => Boolean(o && Object.values(o).some((v) => v !== null));

function coreData(input: StudentInput) {
  return {
    firstNameKm: input.firstNameKm, lastNameKm: input.lastNameKm, firstNameEn: input.firstNameEn, lastNameEn: input.lastNameEn,
    gender: input.gender, dateOfBirth: toDate(input.dateOfBirth), nationality: input.nationality, phone: input.phone, email: input.email,
    maritalStatus: input.maritalStatus, previousSchool: input.previousSchool, educationLevel: input.educationLevel, highSchoolYear: input.highSchoolYear,
    previousStudyProvinceCode: input.previousStudyProvinceCode, educationBackground: input.educationBackground,
    generationId: input.generationId, programId: input.programId, admissionDate: toDate(input.admissionDate),
    scholarship: input.scholarship, admissionNotes: input.admissionNotes, isHistorical: input.isHistorical,
  };
}

export async function createStudentTx(tx: Tx, input: StudentInput, actor: Actor, source = "create") {
  const generation = await tx.generation.findUnique({ where: { id: input.generationId }, select: { intakeYear: true, years: { orderBy: { yearLevel: "asc" }, take: 1, select: { academicYear: { select: { startDate: true } } } } } });
  if (!generation) throw badRequest("Select a generation", { generationId: "Generation not found" });
  const studentCode = input.studentCode ?? (await nextStudentCode(tx, input.generationId));
  if (input.studentCode && (await tx.student.findUnique({ where: { studentCode }, select: { id: true } })))
    throw conflict("This student code is already in use", { studentCode: "This student code is already in use" });

  const student = await tx.student.create({
    data: {
      ...coreData(input), studentCode, status: input.status,
      addresses: { create: ADDRESS_FIELDS.flatMap(([key, type]) => (hasValue(input[key]) ? [{ type, ...(input[key] as AddressInput) }] : [])) },
      family: hasValue(input.family) ? { create: input.family! } : undefined,
      statusHistory: {
        create: {
          newStatus: input.status, effectiveDate: toDate(input.admissionDate) ?? (input.isHistorical ? (generation.years[0]?.academicYear.startDate ?? toDate(`${generation.intakeYear}-01-01`)!) : today()),
          reason: source === "import" ? "Imported record" : "Initial registration", changedById: actor.id, changedByName: actor.name,
        },
      },
    },
    select: { id: true, studentCode: true },
  });
  if (input.classId) await enrollTx(tx, student.id, { classId: input.classId, startDate: input.admissionDate ?? todayISO(), note: null }, actor);
  await audit(tx, actor, source, "student", student.id, { studentCode });
  return student;
}

export async function createStudent(input: StudentInput, user: CurrentUser, allowDuplicate: boolean) {
  if (hasValue(input.family) && !can(user, "students.view_family")) throw forbidden("You cannot edit family information");
  return db.$transaction(async (tx) => {
    if (!allowDuplicate) {
      // Registrations into one generation queue here, so two people entering the same student at once see the warning.
      await tx.$queryRaw`SELECT id FROM generations WHERE id = ${input.generationId}::uuid FOR UPDATE`;
      const [dup] = await findDuplicates(input, tx);
      if (dup) throw new AppError(409, `A student with the same name and date of birth already exists (${dup.studentCode}).`, { duplicate: dup.studentCode });
    }
    return createStudentTx(tx, input, user);
  });
}

async function lockStudent(tx: Tx, id: string, user?: CurrentUser) {
  await tx.$queryRaw`SELECT id FROM students WHERE id = ${id}::uuid FOR UPDATE`;
  const student = await tx.student.findFirst({
    where: user ? scoped(id, user) : { id },
    include: { addresses: true, family: true, enrollments: { where: { status: "ACTIVE" }, include: { class: { include: { generationYear: true } } } } },
  });
  if (!student) throw notFound("Student");
  return student;
}

/** Status and class have their own operations, because both keep history. */
export async function updateStudent(id: string, input: StudentInput, user: CurrentUser) {
  return db.$transaction(async (tx) => {
    const before = await lockStudent(tx, id, user);
    const active = before.enrollments[0]?.class;
    if (active && input.generationId !== active.generationYear.generationId)
      throw conflict("This student is in a class of the current generation. End that enrollment first.", { generationId: "Student is enrolled in a class of another generation" });
    if (active && input.programId !== active.programId)
      throw conflict("To change program, transfer the student to a class in the new program.", { programId: "Transfer the student to a class in the new program" });
    const data = { ...coreData(input), studentCode: input.studentCode ?? before.studentCode };
    const changes: Record<string, unknown> = diff(before, data);
    await tx.student.update({ where: { id }, data });

    for (const [key, type] of ADDRESS_FIELDS) {
      const next = input[key];
      if (next === undefined) continue;
      const prev = before.addresses.find((a) => a.type === type);
      if (!hasValue(next)) {
        if (prev) await tx.studentAddress.delete({ where: { id: prev.id } });
      } else await tx.studentAddress.upsert({ where: { studentId_type: { studentId: id, type } }, create: { studentId: id, type, ...next! }, update: next! });
      const d = diff(prev ?? {}, next ?? { provinceCode: null, districtCode: null, communeCode: null, villageCode: null, addressLine: null, residenceType: null });
      if (Object.keys(d).length) changes[`${key}Address`] = d;
    }
    if (input.family) {
      if (!can(user, "students.view_family")) throw forbidden("You cannot edit family information");
      if (Object.keys(diff(before.family ?? {}, input.family)).length) {
        await tx.studentFamily.upsert({ where: { studentId: id }, create: { studentId: id, ...input.family }, update: input.family });
        changes.family = { from: "[restricted]", to: "[restricted]" };
      }
    }
    if (Object.keys(changes).length) await audit(tx, user, "update", "student", id, changes);
    return { id };
  });
}

const CLOSES_ENROLLMENT: Partial<Record<StudentStatus, EnrollmentStatus>> = {
  GRADUATED: "COMPLETED", DROPPED_OUT: "WITHDRAWN", TRANSFERRED: "WITHDRAWN", WITHDRAWN: "WITHDRAWN",
};
const later = (a: Date, b: Date) => (a > b ? a : b);

async function changeStatusTx(tx: Tx, id: string, input: z.output<typeof statusChangeSchema>, user: CurrentUser) {
  if (input.effectiveDate > todayISO()) throw badRequest("The effective date cannot be in the future", { effectiveDate: "Cannot be in the future" });
  const student = await lockStudent(tx, id, user);
  if (student.status === input.status) throw conflict(`${student.studentCode} already has this status`);
  const effectiveDate = toDate(input.effectiveDate)!;
  await tx.student.update({ where: { id }, data: { status: input.status } });
  await tx.studentStatusHistory.create({
    data: { studentId: id, previousStatus: student.status, newStatus: input.status, effectiveDate, reason: input.reason, changedById: user.id, changedByName: user.name },
  });
  const close = CLOSES_ENROLLMENT[input.status], active = student.enrollments[0];
  if (close && active) await tx.classEnrollment.update({ where: { id: active.id }, data: { status: close, endDate: later(effectiveDate, active.startDate) } });
  await audit(tx, user, "status_change", "student", id, { status: { from: student.status, to: input.status }, effectiveDate: input.effectiveDate, reason: input.reason });
}
export const changeStatus = (id: string, input: z.output<typeof statusChangeSchema>, user: CurrentUser) =>
  db.$transaction((tx) => changeStatusTx(tx, id, input, user));

async function enrollTx(tx: Tx, studentId: string, input: z.output<typeof enrollSchema>, actor: Actor, user?: CurrentUser) {
  // Class first, then student, in every caller: a fixed lock order avoids deadlocks.
  await tx.$queryRaw`SELECT id FROM classes WHERE id = ${input.classId}::uuid FOR UPDATE`;
  const target = await tx.class.findUnique({
    where: { id: input.classId },
    include: { generationYear: { include: { generation: true, academicYear: true } }, _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } },
  });
  if (!target || target.archivedAt) throw badRequest("This class is not available", { classId: "This class is not available" });
  const student = await lockStudent(tx, studentId, user);
  const fail = (message: string) => conflict(`${student.studentCode}: ${message}`, { classId: message });
  if (target.generationYear.generationId !== student.generationId) throw fail("The class belongs to another generation");
  const current = student.enrollments[0];
  if (current?.classId === target.id) throw fail("Already in this class");
  if (!["SELECTED", "ACTIVE", "SUSPENDED"].includes(student.status) && !student.isHistorical) throw fail("Only selected, active or suspended students can join a class");
  if (target.capacity && target._count.enrollments >= target.capacity) throw fail(`Class ${target.name} is full (${target.capacity})`);

  const startDate = toDate(input.startDate)!;
  if (current) {
    const promoted = target.generationYear.yearLevel > current.class.generationYear.yearLevel;
    await tx.classEnrollment.update({
      where: { id: current.id }, data: { status: promoted ? "COMPLETED" : "TRANSFERRED", endDate: later(startDate, current.startDate) },
    });
  }
  // A finished student gets the class on record without appearing to attend it now.
  const finished = !["APPLICANT", "SELECTED", "ACTIVE", "SUSPENDED"].includes(student.status);
  await tx.classEnrollment.create({
    data: {
      studentId, classId: target.id, startDate, note: input.note,
      ...(finished ? { status: "COMPLETED" as const, endDate: later(startDate, target.generationYear.academicYear.endDate) } : {}),
    },
  });
  if (student.programId !== target.programId) await tx.student.update({ where: { id: studentId }, data: { programId: target.programId } });
  await audit(tx, actor, "enroll", "student", studentId, {
    class: { from: current?.class.name ?? null, to: `${target.name} (Year ${target.generationYear.yearLevel})` }, startDate: input.startDate, note: input.note,
  });
}
export const enrollStudent = (id: string, input: z.output<typeof enrollSchema>, user: CurrentUser) =>
  db.$transaction((tx) => enrollTx(tx, id, input, user, user));

async function setArchivedTx(tx: Tx, id: string, archived: boolean, user: CurrentUser) {
  const student = await lockStudent(tx, id, user);
  if (Boolean(student.archivedAt) === archived) return;
  await tx.student.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  await audit(tx, user, archived ? "archive" : "restore", "student", id);
}
export const setArchived = (id: string, archived: boolean, user: CurrentUser) => db.$transaction((tx) => setArchivedTx(tx, id, archived, user));

/** All or nothing: one invalid student rolls the whole batch back. */
export async function bulkStudents(input: z.output<typeof bulkSchema>, user: CurrentUser) {
  const needed = { status: "students.edit", class: "enrollment.manage", archive: "students.archive", restore: "students.archive" } as const;
  if (!can(user, needed[input.action])) throw forbidden();
  const ids = [...new Set(input.ids)].sort();
  await db.$transaction(async (tx) => {
    for (const id of ids) {
      if (input.action === "status") await changeStatusTx(tx, id, input, user);
      else if (input.action === "class") await enrollTx(tx, id, input, user, user);
      else await setArchivedTx(tx, id, input.action === "archive", user);
    }
  }, { timeout: 60_000 });
  return { updated: ids.length };
}

export async function studentActivity(id: string, user: CurrentUser) {
  await assertStudentAccess(id, user);
  const items = await db.auditLog.findMany({ where: { recordType: "student", recordId: id }, orderBy: { id: "desc" }, take: 200 });
  return items.map((a) => ({ id: String(a.id), action: a.action, userName: a.userName, changes: a.changes, createdAt: a.createdAt }));
}

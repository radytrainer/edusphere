import type { Prisma } from "@/generated/prisma/client";
import { EmploymentStatus, Gender, StudentStatus } from "@/generated/prisma/enums";
import { NONE, type StudentFilters } from "@/lib/filters";
import { addYears, todayISO } from "@/lib/utils";
import { can, type CurrentUser } from "../auth";
import { toDate, today } from "../dates";
import { forbidden } from "../errors";

/** Row-level scope. Every query that touches students must include it. */
export function studentScope(user: CurrentUser): Prisma.StudentWhereInput {
  if (can(user, "students.view_all")) return {};
  if (can(user, "students.view_assigned")) return { enrollments: { some: { class: { staff: { some: { userId: user.id } } } } } };
  throw forbidden();
}

/** `values` may contain NONE, meaning the column is empty. */
function nullableIn<T extends string>(values: string[] | undefined, allowed?: Record<string, T>) {
  if (!values?.length) return undefined;
  const real = values.filter((v) => v !== NONE && (!allowed || v in allowed)) as T[];
  return { real, orNull: values.includes(NONE) };
}

export function buildStudentWhere(f: StudentFilters, user: CurrentUser): Prisma.StudentWhereInput {
  const and: Prisma.StudentWhereInput[] = [studentScope(user), { archivedAt: f.archived ? { not: null } : null }];

  for (const token of f.q?.split(/\s+/).filter(Boolean).slice(0, 8) ?? []) {
    const contains = { contains: token, mode: "insensitive" as const };
    and.push({
      OR: [
        { studentCode: contains }, { firstNameEn: contains }, { lastNameEn: contains }, { firstNameKm: contains }, { lastNameKm: contains },
        { phone: contains }, { email: contains },
        { generation: { name: contains } },
        { program: { OR: [{ code: contains }, { name: contains }] } },
        { addresses: { some: { type: "PERMANENT", province: { OR: [{ nameEn: contains }, { nameKm: contains }] } } } },
      ],
    });
  }
  if (f.ids) and.push({ id: { in: f.ids } });
  if (f.generationId?.length) and.push({ generationId: { in: f.generationId } });

  const program = nullableIn(f.programId);
  if (program) and.push({ OR: [{ programId: { in: program.real } }, ...(program.orNull ? [{ programId: null }] : [])] });
  const gender = nullableIn(f.gender, Gender);
  if (gender) and.push({ OR: [{ gender: { in: gender.real } }, ...(gender.orNull ? [{ gender: null }] : [])] });
  const status = nullableIn(f.status, StudentStatus);
  if (status) and.push({ status: { in: status.real } });

  if (f.classId) and.push({ enrollments: { some: { classId: f.classId, status: { in: ["ACTIVE", "COMPLETED"] } } } });

  const type = f.provinceBasis;
  const province = nullableIn(f.provinceCode);
  if (province)
    and.push({
      OR: [
        { addresses: { some: { type, provinceCode: { in: province.real } } } },
        ...(province.orNull ? [{ addresses: { none: { type, provinceCode: { not: null } } } }] : []),
      ],
    });
  const district = nullableIn(f.districtCode);
  if (district)
    and.push({
      OR: [
        { addresses: { some: { type, districtCode: { in: district.real } } } },
        ...(district.orNull ? [{ addresses: { none: { type, districtCode: { not: null } } } }] : []),
      ],
    });

  // Age N covers birthdays in (today - N - 1 years, today - N years].
  const now = todayISO();
  if (f.ageMin !== undefined) and.push({ dateOfBirth: { lte: toDate(addYears(now, -f.ageMin))! } });
  if (f.ageMax !== undefined) and.push({ dateOfBirth: { gt: toDate(addYears(now, -f.ageMax - 1))! } });

  if (f.intakeFrom || f.intakeTo) and.push({ generation: { intakeYear: { gte: f.intakeFrom, lte: f.intakeTo } } });
  if (f.academicYearId) and.push({ generation: { years: { some: { yearLevel: f.yearLevel, academicYearId: f.academicYearId } } } });
  else if (f.yearLevel) {
    // Today's study year is the last one that has started, so students stay in Year 1 during the holiday before Year 2.
    const started = { academicYear: { startDate: { lte: today() } } };
    and.push(
      { generation: { years: { some: { yearLevel: f.yearLevel, ...started }, none: { yearLevel: { gt: f.yearLevel }, ...started } } } },
      { generation: { years: { some: { academicYear: { endDate: { gte: today() } } } } } },
    );
  }
  if (f.admittedFrom || f.admittedTo)
    and.push({ admissionDate: { gte: toDate(f.admittedFrom) ?? undefined, lte: toDate(f.admittedTo) ?? undefined } });

  const employment = nullableIn(f.employment, EmploymentStatus);
  if (employment && can(user, "careers.view"))
    and.push({
      OR: [
        { employments: { some: { isCurrent: true, archivedAt: null, status: { in: employment.real } } } },
        ...(employment.orNull ? [{ employments: { none: { isCurrent: true, archivedAt: null } } }] : []),
      ],
    });
  return { AND: and };
}

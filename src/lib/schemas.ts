import { z } from "zod";
import { DOCUMENT_CATEGORIES } from "./labels";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
export const optText = (max = 200) => z.preprocess(blank, z.string().trim().max(max).nullish()).transform((v) => v ?? null);
export const reqText = (label: string, max = 200) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max);
export const optDate = z.preprocess(blank, z.iso.date("Enter a valid date").nullish()).transform((v) => v ?? null);
export const reqDate = z.iso.date("Enter a valid date");
export const optId = z.preprocess(blank, z.uuid().nullish()).transform((v) => v ?? null);
export const optInt = (min: number, max: number) =>
  z.preprocess((v) => { const b = blank(v); return b == null ? null : Number(b); },
    z.number({ error: "Enter a number" }).int("Enter a whole number").min(min, `Minimum is ${min}`).max(max, `Maximum is ${max}`).nullable());
export const reqNum = (min: number, max: number) =>
  z.preprocess((v) => (blank(v) == null ? undefined : Number(v)), z.number({ error: "Enter a number" }).min(min, `Minimum is ${min}`).max(max, `Maximum is ${max}`));
const optEnum = <const T extends readonly [string, ...string[]]>(values: T) => z.preprocess(blank, z.enum(values).nullish()).transform((v) => v ?? null);
const code = (digits: number) => z.preprocess(blank, z.string().regex(new RegExp(`^\\d{${digits}}$`), "Invalid location").nullish()).transform((v) => v ?? null);
const email = z.preprocess(blank, z.email("Enter a valid email").max(200).nullish()).transform((v) => v?.toLowerCase() ?? null);
const phone = z.preprocess(blank, z.string().trim().regex(/^[+\d][\d\s().\-/]{5,29}$/, "Enter a valid phone number").nullish()).transform((v) => v ?? null);

export const STATUSES = ["APPLICANT", "SELECTED", "ACTIVE", "GRADUATED", "DROPPED_OUT", "SUSPENDED", "TRANSFERRED", "WITHDRAWN"] as const;

export const addressSchema = z.object({
  provinceCode: code(2),
  districtCode: code(4),
  communeCode: code(6),
  villageCode: code(8),
  addressLine: optText(300),
  residenceType: optEnum(["URBAN", "RURAL"]),
}).superRefine((a, ctx) => {
  const chain = [["districtCode", a.districtCode, a.provinceCode], ["communeCode", a.communeCode, a.districtCode], ["villageCode", a.villageCode, a.communeCode]] as const;
  for (const [path, child, parent] of chain)
    if (child && (!parent || !child.startsWith(parent))) ctx.addIssue({ code: "custom", path: [path], message: "Does not belong to the selected parent location" });
});
export type AddressInput = z.output<typeof addressSchema>;

export const familySchema = z.object({
  fatherName: optText(), fatherOccupation: optText(), motherName: optText(), motherOccupation: optText(), guardianName: optText(),
  familyMembers: optInt(1, 50), siblings: optInt(0, 40),
  emergencyName: optText(), emergencyPhone: phone, emergencyRelationship: optText(80),
});

export const studentSchema = z.object({
  isHistorical: z.boolean().default(false),
  studentCode: z.preprocess(blank, z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9\-_/.]{1,39}$/, "Use letters, digits, - _ / .").nullish()).transform((v) => v ?? null),
  firstNameKm: optText(100), lastNameKm: optText(100), firstNameEn: optText(100), lastNameEn: optText(100),
  gender: optEnum(["MALE", "FEMALE", "OTHER"]),
  dateOfBirth: optDate,
  nationality: optText(80),
  phone, email,
  maritalStatus: optEnum(["SINGLE", "MARRIED", "DIVORCED", "WIDOWED"]),
  birth: addressSchema.nullish(),
  permanent: addressSchema.nullish(),
  current: addressSchema.nullish(),
  family: familySchema.nullish(),
  previousSchool: optText(),
  educationLevel: optEnum(["PRIMARY", "LOWER_SECONDARY", "UPPER_SECONDARY", "VOCATIONAL", "ASSOCIATE", "BACHELOR", "OTHER"]),
  highSchoolYear: optInt(1960, 2100),
  previousStudyProvinceCode: code(2),
  educationBackground: optText(2000),
  generationId: z.uuid("Select a generation"),
  programId: optId,
  classId: optId,
  admissionDate: optDate,
  status: z.enum(STATUSES).default("ACTIVE"),
  scholarship: optText(300),
  admissionNotes: optText(2000),
}).superRefine((s, ctx) => {
  const need = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  const km = s.firstNameKm && s.lastNameKm, en = s.firstNameEn && s.lastNameEn;
  if (s.isHistorical ? !(s.firstNameKm || s.lastNameKm || s.firstNameEn || s.lastNameEn) : !(km || en))
    need(s.firstNameKm || s.lastNameKm ? "firstNameKm" : "firstNameEn", "Enter first and last name in Khmer or English");
  if (!s.isHistorical) {
    if (!s.gender) need("gender", "Select a gender");
    if (!s.dateOfBirth) need("dateOfBirth", "Enter the date of birth");
  }
  if (s.dateOfBirth) {
    const year = Number(s.dateOfBirth.slice(0, 4));
    if (year < 1940 || s.dateOfBirth > new Date().toISOString().slice(0, 10)) need("dateOfBirth", "Date of birth is out of range");
  }
});
export type StudentFormValues = z.input<typeof studentSchema>;
export type StudentInput = z.output<typeof studentSchema>;

export const statusChangeSchema = z.object({
  status: z.enum(STATUSES, "Select a status"), effectiveDate: reqDate, reason: optText(1000),
});
const bulkIds = z.array(z.uuid()).min(1).max(500);
export const bulkSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), ids: bulkIds, status: z.enum(STATUSES), effectiveDate: reqDate, reason: optText(1000) }),
  z.object({ action: z.literal("class"), ids: bulkIds, classId: z.uuid(), startDate: reqDate, note: optText(500) }),
  z.object({ action: z.literal("archive"), ids: bulkIds }),
  z.object({ action: z.literal("restore"), ids: bulkIds }),
]);
export const enrollSchema = z.object({ classId: z.uuid("Select a class"), startDate: reqDate, note: optText(500) });

const whole = (min: number, max: number) => reqNum(min, max).refine((n) => Number.isInteger(n), "Enter a whole number");

export const generationSchema = z.object({
  intakeYear: whole(1990, 2200),
  name: optText(80),
  durationYears: whole(1, 6),
  status: z.enum(["PLANNED", "ACTIVE", "COMPLETED"]),
  gradingSchemeId: optId,
  notes: optText(2000),
});
export const generationYearSchema = z.object({ academicYearId: z.uuid("Select an academic year") });

export const programSchema = z.object({ code: reqText("Code", 20).transform((v) => v.toUpperCase()), name: reqText("Name"), nameKm: optText(), description: optText(1000) });
export const classSchema = z.object({
  generationYearId: z.uuid("Select a generation year"), programId: z.uuid("Select a program"),
  name: reqText("Name", 40), room: optText(60), capacity: optInt(1, 1000),
});
export const classUpdateSchema = z.object({ name: reqText("Name", 40), room: optText(60), capacity: optInt(1, 1000) });
export const classStaffSchema = z.object({ userIds: z.array(z.uuid()).max(50) });

export const academicYearSchema = z.object({
  year: whole(1990, 2200), name: optText(80), startDate: reqDate, endDate: reqDate,
  applyTo: z.enum(["one", "later", "all"]).default("one"),
}).refine((v) => v.endDate > v.startDate, { path: ["endDate"], message: "Must be after the start date" });
export const termSchema = z.object({
  academicYearId: z.uuid("Select an academic year"), name: reqText("Name", 80), sequence: whole(1, 12), startDate: optDate, endDate: optDate,
}).refine((v) => !v.startDate || !v.endDate || v.endDate > v.startDate, { path: ["endDate"], message: "Must be after the start date" });
export const courseSchema = z.object({ code: reqText("Code", 20).transform((v) => v.toUpperCase()), name: reqText("Name"), description: optText(1000) });
export const assessmentSchema = z.object({ id: z.uuid().optional(), name: reqText("Name", 60), weight: reqNum(0.01, 100), maxScore: reqNum(0.01, 9999) });
export const offeringSchema = z.object({
  generationYearId: z.uuid("Select a generation year"), programId: z.uuid("Select a program"), courseId: z.uuid("Select a course"),
  termId: z.uuid("Select a term"), credits: reqNum(0, 99), assessments: z.array(assessmentSchema).min(1, "Add at least one assessment").max(10),
}).superRefine((v, ctx) => {
  if (Math.abs(v.assessments.reduce((s, a) => s + a.weight, 0) - 100) > 0.01) ctx.addIssue({ code: "custom", path: ["assessments"], message: "Weights must add up to 100" });
  if (new Set(v.assessments.map((a) => a.name.toLowerCase())).size !== v.assessments.length) ctx.addIssue({ code: "custom", path: ["assessments"], message: "Assessment names must be unique" });
});
export const gradingSchema = z.object({
  name: reqText("Name", 80), passMark: reqNum(0, 100), isDefault: z.boolean().default(false),
  rules: z.array(z.object({ letter: reqText("Letter", 5), minPercent: reqNum(0, 100), gradePoint: reqNum(0, 9.99), description: optText(80) })).min(1).max(20),
}).superRefine((v, ctx) => {
  if (!v.rules.some((r) => r.minPercent === 0)) ctx.addIssue({ code: "custom", path: ["rules"], message: "One grade must start at 0%" });
  if (new Set(v.rules.map((r) => r.minPercent)).size !== v.rules.length || new Set(v.rules.map((r) => r.letter)).size !== v.rules.length)
    ctx.addIssue({ code: "custom", path: ["rules"], message: "Letters and minimum percentages must be unique" });
});
export const scoresSchema = z.object({
  scores: z.array(z.object({ studentId: z.uuid(), assessmentId: z.uuid(), score: z.number().min(0).max(9999).nullable() })).min(1).max(5000),
});

export const internshipSchema = z.object({
  studentId: z.uuid("Select a student"), company: reqText("Company"), position: optText(), startDate: optDate, endDate: optDate, notes: optText(2000),
}).refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, { path: ["endDate"], message: "Must not be before the start date" });
export const employmentSchema = z.object({
  studentId: z.uuid("Select a student"),
  status: z.enum(["FULL_TIME", "PART_TIME", "SELF_EMPLOYED", "FREELANCE", "LOOKING", "FURTHER_STUDY", "NOT_LOOKING"], "Select a status"),
  company: optText(), position: optText(),
  // undefined = leave unchanged (the editor may not be allowed to see it), null = clear
  salary: z.preprocess((v) => { const b = blank(v); return b == null ? b : Number(b); }, z.number({ error: "Enter a number" }).min(0).max(99_999_999).nullish()),
  startDate: optDate, notes: optText(2000),
});

export const passwordSchema = z.string().min(12, "Use at least 12 characters").max(200);
export const loginSchema = z.object({ email: z.email("Enter a valid email").transform((v) => v.toLowerCase()), password: z.string().min(1, "Enter your password").max(200) });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1, "Enter your current password").max(200), newPassword: passwordSchema });
export const userCreateSchema = z.object({ name: reqText("Name"), email: z.email("Enter a valid email").transform((v) => v.toLowerCase()), roleId: z.uuid("Select a role"), password: passwordSchema });
export const userUpdateSchema = z.object({
  name: reqText("Name"), roleId: z.uuid("Select a role"), isActive: z.boolean(),
  password: z.preprocess(blank, passwordSchema.nullish()),
});
export const roleSchema = z.object({ name: reqText("Name", 80), description: optText(300), permissions: z.array(z.string()) });
export const schoolSchema = z.object({ name: reqText("Name"), nameKm: optText(), address: optText(300), phone, email, establishedYear: whole(1900, 2200), publicPage: z.boolean() });
export const locationHistorySchema = z.object({
  level: z.enum(["PROVINCE", "DISTRICT", "COMMUNE", "VILLAGE"]), code: z.string().regex(/^(\d{2}){1,4}$/, "Enter the current official code"),
  formerCode: optText(8), nameKm: optText(), nameEn: optText(), validFrom: optDate, validTo: optDate, note: optText(500),
}).refine((v) => v.nameKm || v.nameEn, { path: ["nameEn"], message: "Enter the former name in Khmer or English" });
export const documentCategorySchema = z.enum(DOCUMENT_CATEGORIES);

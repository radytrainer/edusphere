import type { StudentFilters } from "@/lib/filters";
import { IMPORT_FIELDS } from "@/lib/import-fields";
import { EDUCATION, GENDER, GENERATION_STATUS, MARITAL, RESIDENCE, STATUS } from "@/lib/labels";
import { REPORTS, type ReportKey } from "@/lib/reports";
import { ageFrom, fmtNumber, percent, todayISO } from "@/lib/utils";
import { audit } from "../audit";
import { can, type CurrentUser } from "../auth";
import { db } from "../db";
import { badRequest } from "../errors";
import { overview } from "./analytics";
import { csvBuffer, workbookBuffer, type Sheet, type SheetColumn } from "./excel";
import { formatCell, reportPdf, transcriptPdf } from "./pdf";
import { runReport } from "./reports";
import { transcript } from "./results";
import { buildStudentWhere } from "./student-query";
import { studentOrder } from "./students";

export type Format = "xlsx" | "csv" | "pdf";
export const isFormat = (f: string | null): f is Format => f === "xlsx" || f === "csv" || f === "pdf";
const MIME: Record<Format, string> = { xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv; charset=utf-8", pdf: "application/pdf" };
const PDF_LIMIT = 3000;

export const download = (data: Buffer, format: Format, name: string) =>
  new Response(new Uint8Array(data), {
    headers: { "Content-Type": MIME[format], "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${name}.${format}`)}`, "Cache-Control": "no-store" },
  });

async function describeFilters(f: StudentFilters) {
  const [generations, programs, provinces] = await Promise.all([db.generation.findMany(), db.program.findMany(), db.province.findMany()]);
  const named = (ids: string[] | undefined, of: (id: string) => string | undefined) => ids?.map((id) => (id === "none" ? "not recorded" : of(id))).filter(Boolean).join(", ");
  const parts = [
    f.q && `search “${f.q}”`, f.ids && `${f.ids.length} selected students`,
    named(f.generationId, (id) => generations.find((g) => g.id === id)?.name), named(f.programId, (id) => programs.find((p) => p.id === id)?.code),
    named(f.gender, (g) => GENDER[g as keyof typeof GENDER]), named(f.status, (s) => STATUS[s as keyof typeof STATUS]), named(f.provinceCode, (c) => provinces.find((p) => p.code === c)?.nameEn),
    f.classId && "one class", f.districtCode && "selected district", (f.intakeFrom || f.intakeTo) && `intake ${f.intakeFrom ?? "start"}–${f.intakeTo ?? "now"}`,
    (f.ageMin !== undefined || f.ageMax !== undefined) && `age ${f.ageMin ?? 0}–${f.ageMax ?? "any"}`, f.yearLevel && `Year ${f.yearLevel}`, f.archived && "archived",
  ].filter(Boolean);
  return parts.length ? `Filters: ${parts.join(" · ")}` : "All students";
}

export async function exportStudents(filters: StudentFilters, format: Format, sort: string | null, user: CurrentUser) {
  const where = buildStudentWhere(filters, user);
  if (format === "pdf" && (await db.student.count({ where })) > PDF_LIMIT) throw badRequest(`PDF lists are limited to ${PDF_LIMIT} students. Use Excel, or add a filter.`);
  const family = can(user, "students.view_family");
  const students = await db.student.findMany({
    where, orderBy: studentOrder(sort ?? "code:asc"),
    include: {
      generation: true, program: true, family, addresses: { include: { province: true, district: true, commune: true, village: true } },
      enrollments: { where: { status: "ACTIVE" }, include: { class: { include: { generationYear: true } } } },
    },
  });
  const rows = students.map((s) => {
    const at = (type: string) => s.addresses.find((a) => a.type === type);
    const home = at("PERMANENT"), birth = at("BIRTH"), current = at("CURRENT"), cls = s.enrollments[0]?.class;
    return {
      ...(s.family ?? {}), studentCode: s.studentCode, lastNameEn: s.lastNameEn, firstNameEn: s.firstNameEn, lastNameKm: s.lastNameKm, firstNameKm: s.firstNameKm,
      gender: s.gender && GENDER[s.gender], dateOfBirth: s.dateOfBirth, age: ageFrom(s.dateOfBirth), nationality: s.nationality, phone: s.phone, email: s.email,
      maritalStatus: s.maritalStatus && MARITAL[s.maritalStatus], generation: s.generation.graduationYear, program: s.program?.code, className: cls?.name, yearLevel: cls?.generationYear.yearLevel,
      admissionDate: s.admissionDate, status: STATUS[s.status], scholarship: s.scholarship, province: home?.province?.nameEn, district: home?.district?.nameEn, commune: home?.commune?.nameEn,
      village: home?.village?.nameEn, residenceType: home?.residenceType && RESIDENCE[home.residenceType], birthProvince: birth?.province?.nameEn, currentProvince: current?.province?.nameEn,
      currentAddress: current?.addressLine, previousSchool: s.previousSchool, educationLevel: s.educationLevel && EDUCATION[s.educationLevel], highSchoolYear: s.highSchoolYear,
    };
  });
  // Same labels as the import fields, so an exported file can be imported again.
  const NUMERIC = new Set(["age", "yearLevel", "familyMembers", "siblings"]);
  const skip = new Set(["fullNameEn", "fullNameKm", "admissionNotes", "educationBackground"]);
  const columns: SheetColumn[] = IMPORT_FIELDS.filter((f) => !skip.has(f.key) && (!f.sensitive || family)).map((f) => ({
    key: f.key, label: f.label, type: f.key === "dateOfBirth" || f.key === "admissionDate" ? "date" : NUMERIC.has(f.key) ? "number" : "text",
  }));
  columns.splice(columns.findIndex((c) => c.key === "dateOfBirth") + 1, 0, { key: "age", label: "Age", type: "number" });
  const subtitle = await describeFilters(filters), name = `students-${todayISO()}`;
  await audit(null, user, "export", "student_list", null, { format, records: rows.length, filters: subtitle });

  if (format === "csv") return download(csvBuffer(columns, rows), format, name);
  const s = { total: rows.length, male: students.filter((x) => x.gender === "MALE").length, female: students.filter((x) => x.gender === "FEMALE").length };
  if (format === "pdf") {
    const list = rows.map((r) => ({ ...r, nameEn: [r.lastNameEn, r.firstNameEn].filter(Boolean).join(" "), nameKm: [r.lastNameKm, r.firstNameKm].filter(Boolean).join(" "), generation: String(r.generation) }));
    return download(await reportPdf({
      title: "Student list", subtitle, rows: list,
      summary: [{ label: "Students", value: fmtNumber(s.total) }, { label: "Male", value: fmtNumber(s.male) }, { label: "Female", value: fmtNumber(s.female) }, { label: "Female share", value: `${percent(s.female, s.total)}%` }],
      columns: [
        { key: "studentCode", label: "Code", type: "text", weight: 1.1 }, { key: "nameEn", label: "Name", type: "text", weight: 2 }, { key: "nameKm", label: "Khmer name", type: "text", weight: 2 },
        { key: "gender", label: "Gender", type: "text", weight: 0.8 }, { key: "dateOfBirth", label: "Date of birth", type: "date", weight: 1.2 }, { key: "generation", label: "Generation", type: "text", weight: 0.9 },
        { key: "program", label: "Program", type: "text", weight: 0.9 }, { key: "province", label: "Province", type: "text", weight: 1.5 }, { key: "phone", label: "Phone", type: "text", weight: 1.3 }, { key: "status", label: "Status", type: "text", weight: 1.1 },
      ],
    }), format, name);
  }
  const o = await overview(filters, user);
  const breakdown = (title: string, items: { label: string; total: number; male: number; female: number }[]): Sheet => ({
    name: title, columns: [{ key: "label", label: title.replace("By ", "").replace(/^./, (c) => c.toUpperCase()), type: "text" }, { key: "total", label: "Students", type: "number" }, { key: "male", label: "Male", type: "number" }, { key: "female", label: "Female", type: "number" }],
    rows: items, totals: true, subtitle,
  });
  return download(await workbookBuffer([
    { name: "Students", title: "Student list", subtitle, columns, rows },
    breakdown("By generation", o.byGeneration), breakdown("By program", o.byProgram), breakdown("By province", o.byProvince),
  ]), format, name);
}

export async function exportReport(key: ReportKey, groupBy: string | null, filters: StudentFilters, format: Format, user: CurrentUser) {
  const report = await runReport(key, groupBy, filters, user);
  const rows = report.rows.map((r) => r.cells), subtitle = await describeFilters(filters), name = `${key}-report-${todayISO()}`;
  await audit(null, user, "export", "report", key, { format, groupBy: report.groupBy, filters: subtitle });
  if (format === "csv") return download(csvBuffer(report.columns, rows), format, name);
  if (format === "xlsx")
    return download(await workbookBuffer([
      { name: REPORTS[key].title, subtitle, columns: report.columns, rows },
      { name: "Summary", subtitle, columns: [{ key: "label", label: "Measure", type: "text", width: 34 }, { key: "value", label: "Value", type: "text" }], rows: report.summary.map((s) => ({ label: s.label, value: formatCell(s.value, s.type) })) },
    ]), format, name);
  return download(await reportPdf({ title: report.title, subtitle, columns: report.columns, rows, chart: report.chart, summary: report.summary.map((s) => ({ label: s.label, value: formatCell(s.value, s.type) || "–" })) }), format, name);
}

export async function exportDashboard(filters: StudentFilters, format: Format, user: CurrentUser) {
  const o = await overview(filters, user), subtitle = await describeFilters(filters), name = `dashboard-${todayISO()}`;
  await audit(null, user, "export", "dashboard", null, { format, filters: subtitle });
  const sections = [["Generation", o.byGeneration], ["Program", o.byProgram], ["Province", o.byProvince], ["Gender", o.byGender], ["Status", o.byStatus], ["Age group", o.byAge], ["Study year", o.yearLevels]] as const;
  const counts: SheetColumn[] = [{ key: "total", label: "Students", type: "number" }, { key: "male", label: "Male", type: "number" }, { key: "female", label: "Female", type: "number" }];
  const t = o.totals, summary: [string, number][] = [["Students", t.total], ["Studying", t.studying], ["Graduated", t.graduated], ["Dropped out", t.droppedOut], ["Male", t.male], ["Female", t.female], ["Generations", t.generations], ["Programs", t.programs]];
  const flat = sections.flatMap(([section, items]) => items.map((i) => ({ section, label: i.label, total: i.total, male: i.male, female: i.female })));
  const flatColumns: SheetColumn[] = [{ key: "section", label: "Breakdown", type: "text" }, { key: "label", label: "Group", type: "text" }, ...counts];
  if (format === "csv") return download(csvBuffer(flatColumns, flat), format, name);
  if (format === "pdf") return download(await reportPdf({ title: "Dashboard report", subtitle, summary: summary.slice(0, 6).map(([label, v]) => ({ label, value: fmtNumber(v) })), columns: flatColumns, rows: flat }), format, name);
  return download(await workbookBuffer([
    { name: "Overview", subtitle, columns: [{ key: "label", label: "Measure", type: "text", width: 30 }, { key: "value", label: "Value", type: "number" }], rows: summary.map(([label, value]) => ({ label, value })) },
    ...sections.map(([section, items]): Sheet => ({ name: section, title: `Students by ${section.toLowerCase()}`, subtitle, columns: [{ key: "label", label: section, type: "text" }, ...counts], rows: items, totals: true })),
  ]), format, name);
}

export async function exportTranscript(studentId: string, user: CurrentUser) {
  const t = await transcript(studentId, user);
  await audit(null, user, "transcript_export", "student", studentId);
  return download(await transcriptPdf(t), "pdf", `transcript-${t.student.studentCode}`);
}

/** Blank import template whose dropdowns come from the current programs and provinces. */
export async function importTemplate(user: CurrentUser) {
  const [programs, provinces, generations] = await Promise.all([db.program.findMany({ where: { archivedAt: null }, orderBy: { code: "asc" } }), db.province.findMany({ orderBy: { code: "asc" } }), db.generation.findMany({ orderBy: { intakeYear: "desc" } })]);
  const lists: Record<string, string[]> = {
    gender: Object.values(GENDER), status: Object.values(STATUS), maritalStatus: Object.values(MARITAL), residenceType: Object.values(RESIDENCE),
    ...(programs.length ? { program: [`='Lists'!$A$5:$A$${4 + programs.length}`] } : {}), province: [`='Lists'!$B$5:$B$${4 + provinces.length}`], birthProvince: [`='Lists'!$B$5:$B$${4 + provinces.length}`], currentProvince: [`='Lists'!$B$5:$B$${4 + provinces.length}`],
  };
  const columns: SheetColumn[] = IMPORT_FIELDS.filter((f) => f.key !== "fullNameEn" && f.key !== "fullNameKm" && (!f.sensitive || can(user, "students.view_family"))).map((f) => ({
    key: f.key, label: f.label, type: f.key === "dateOfBirth" || f.key === "admissionDate" ? "date" : "text", options: lists[f.key], width: Math.max(14, f.label.length + 3),
  }));
  const rows = provinces.map((p, i) => ({ program: programs[i]?.code, province: p.nameEn, khmer: p.nameKm, generation: generations[i]?.graduationYear, status: generations[i] && GENERATION_STATUS[generations[i].status] }));
  return download(await workbookBuffer([
    { name: "Students", title: "Student import template", subtitle: "Fill one student per row. Dates are day/month/year. Historical records may leave anything except the name empty.", columns, rows: [], blankRows: 500 },
    { name: "Lists", title: "Reference lists", columns: [{ key: "program", label: "Program", type: "text" }, { key: "province", label: "Province", type: "text" }, { key: "khmer", label: "Province (Khmer)", type: "text" }, { key: "generation", label: "Generation", type: "text" }, { key: "status", label: "Generation status", type: "text" }], rows },
  ]), "xlsx", "edusphere-import-template");
}

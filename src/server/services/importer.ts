import type { Prisma } from "@/generated/prisma/client";
import { IMPORT_FIELDS, suggestMapping } from "@/lib/import-fields";
import { STATUS } from "@/lib/labels";
import { studentSchema, type StudentFormValues, type StudentInput } from "@/lib/schemas";
import { audit } from "../audit";
import { can, type CurrentUser } from "../auth";
import { db } from "../db";
import { AppError, badRequest, conflict, notFound } from "../errors";
import { createGenerationTx, generationPhase, knownYears } from "./academics";
import { workbookBuffer } from "./excel";
import {
  MAX_FILE, normalizePlace, parseDate, parseEducation, parseGender, parseMarital, parseResidence, parseStatus, parseTable,
} from "./import-parse";
import { createStudentTx } from "./students";

/** Study years of a generation that an import has to create. */
const DURATION = 2;
type Row = { n: number; v: string[] };
type Mapping = Record<string, string>;
export type ImportOptions = { generationId: string | null; isHistorical: boolean; mapping: Mapping };
type Issue = { field: string | null; severity: "error" | "warning" | "duplicate"; message: string };
type Checked = { row: Row; input: StudentInput | null; newGeneration: number | null; issues: Issue[] };

const load = async (id: string, user: CurrentUser) => {
  const job = await db.importJob.findUnique({ where: { id } });
  // Uploaded files hold personal data, so an unfinished job is private to the person who uploaded it.
  if (!job || job.createdById !== user.id) throw notFound("Import");
  return job;
};

export async function uploadImport(file: File, user: CurrentUser) {
  if (file.size > MAX_FILE) throw badRequest("The file is too large. The limit is 10 MB.");
  const { headers, rows, blank } = parseTable(file.name, Buffer.from(await file.arrayBuffer()));
  const suggested = suggestMapping(headers);
  // Abandoned uploads should not keep personal data around.
  await db.importJob.deleteMany({ where: { status: { in: ["UPLOADED", "VALIDATED"] }, updatedAt: { lt: new Date(Date.now() - 24 * 3600_000) } } });
  const job = await db.importJob.create({
    data: { fileName: file.name.slice(0, 200), headers, rows, total: rows.length + blank, skipped: blank, mapping: suggested, createdById: user.id, createdByName: user.name },
    select: { id: true },
  });
  return { id: job.id, fileName: file.name, headers, preview: rows.slice(0, 10), total: rows.length, blank, mapping: suggested };
}

// ───────────── Validation ─────────────
async function loadContext() {
  const [generations, programs, provinces, districts, communes, history, classes, existing, years] = await Promise.all([
    db.generation.findMany({ select: { id: true, graduationYear: true, name: true, status: true } }),
    db.program.findMany({ select: { id: true, code: true, name: true, nameKm: true } }),
    db.province.findMany(), db.district.findMany(), db.commune.findMany(), db.locationHistory.findMany(),
    db.class.findMany({ where: { archivedAt: null }, select: { id: true, name: true, programId: true, generationYear: { select: { generationId: true, yearLevel: true } } } }),
    db.student.findMany({ select: { studentCode: true, firstNameEn: true, lastNameEn: true, firstNameKm: true, lastNameKm: true, dateOfBirth: true } }),
    knownYears(),
  ]);
  const places = new Map<string, string>();
  const addPlace = (code: string, names: (string | null)[]) => {
    const parent = code.slice(0, -2);
    places.set(`${parent}|${code}`, code);
    for (const n of names) if (n && normalizePlace(n)) places.set(`${parent}|${normalizePlace(n)}`, code);
  };
  // Former names first, so a current name always wins.
  for (const h of history) if (h.level !== "VILLAGE") { addPlace(h.code, [h.nameEn, h.nameKm]); if (h.formerCode) places.set(`${h.code.slice(0, -2)}|${h.formerCode}`, h.code); }
  for (const p of [...provinces, ...districts, ...communes]) addPlace(p.code, [p.nameEn, p.nameKm]);
  return { years, generations, programs, places, classes, codes: new Set(existing.map((s) => s.studentCode.toLowerCase())), people: new Map(existing.flatMap((s) => personKeys(s, s.dateOfBirth?.toISOString().slice(0, 10)).map((k) => [k, s.studentCode]))) };
}
type Context = Awaited<ReturnType<typeof loadContext>>;

function personKeys(s: { firstNameEn?: string | null; lastNameEn?: string | null; firstNameKm?: string | null; lastNameKm?: string | null }, dob?: string | null) {
  if (!dob) return [];
  return [[s.lastNameEn, s.firstNameEn], [s.lastNameKm, s.firstNameKm]].filter((p) => p[0] && p[1]).map((p) => `${p.join(" ").toLowerCase()}|${dob}`);
}

function checkRow(row: Row, opts: ImportOptions, ctx: Context, villages: Map<string, string>): Checked {
  const issues: Issue[] = [];
  const value = (key: string) => {
    const index = Object.keys(opts.mapping).find((i) => opts.mapping[i] === key);
    return index === undefined ? "" : (row.v[Number(index)] ?? "");
  };
  // Historical files often hold values that no longer fit. Keep the record, drop the value and say so.
  const unreadable = (field: string, message: string) => void issues.push({ field, severity: opts.isHistorical ? "warning" : "error", message: opts.isHistorical ? `${message}. It will be left empty.` : message });
  const parsed = <T>(field: string, parse: (s: string) => T | null, what: string) => {
    const raw = value(field);
    if (!raw) return null;
    const out = parse(raw);
    if (out === null) unreadable(field, `“${raw}” is not a recognised ${what}`);
    return out;
  };
  const names = (full: string, first: string, last: string) => {
    if (value(first) || value(last) || !value(full)) return { first: value(first), last: value(last) };
    const [family, ...given] = value(full).split(/[\s​]+/).filter(Boolean);
    return given.length ? { last: family, first: given.join(" ") } : { last: "", first: family };
  };
  const en = names("fullNameEn", "firstNameEn", "lastNameEn"), km = names("fullNameKm", "firstNameKm", "lastNameKm");

  let generation = ctx.generations.find((g) => g.id === opts.generationId);
  let newGeneration: number | null = null;
  if (!generation) {
    const raw = value("generation");
    // "2007", "Generation 2007" and "2005-2007" all mean the generation that graduates in 2007.
    newGeneration = Number(raw.match(/(?<!\d)(19|20|21)\d{2}(?!\d)/g)?.at(-1) ?? NaN) || null;
    generation = ctx.generations.find((g) => g.name.toLowerCase() === raw.toLowerCase()) ?? ctx.generations.find((g) => g.graduationYear === newGeneration);
    if (!generation && (!newGeneration || newGeneration < 1990 + DURATION)) issues.push({ field: "generation", severity: "error", message: raw ? `“${raw}” does not contain a valid graduation year` : "Generation is missing" });
    else if (!generation) issues.push({ field: "generation", severity: "warning", message: `Generation ${newGeneration} does not exist yet and will be created` });
  }

  const programText = value("program");
  const same = (a: string | null) => a?.toLowerCase() === programText.toLowerCase();
  const program = programText ? ctx.programs.find((p) => same(p.code) || same(p.name) || same(p.nameKm)) : undefined;
  if (programText && !program) unreadable("program", `Program “${programText}” does not exist`);

  const place = (field: string, parent: string, what: string) => {
    const raw = value(field);
    if (!raw) return null;
    const found = ctx.places.get(`${parent}|${raw}`) ?? ctx.places.get(`${parent}|${normalizePlace(raw)}`);
    if (!found) unreadable(field, `“${raw}” is not a ${what}${parent ? " in the given parent location" : ""}`);
    return found ?? null;
  };
  const province = place("province", "", "province");
  const district = province ? place("district", province, "district") : null;
  const commune = district ? place("commune", district, "commune") : null;
  const villageText = value("village");
  const village = commune && villageText ? (villages.get(`${commune}|${normalizePlace(villageText)}`) ?? null) : null;
  if (commune && villageText && !village) issues.push({ field: "village", severity: "warning", message: `“${villageText}” is not a village in this commune. It will be left empty.` });
  if (!province && value("district")) issues.push({ field: "district", severity: "warning", message: "The district needs a valid province. It will be left empty." });
  const currentProvince = place("currentProvince", "", "province"), birthProvince = place("birthProvince", "", "province");

  const classText = value("className");
  let classId: string | null = null;
  if (classText && generation) {
    const level = Number(value("yearLevel").match(/\d/)?.[0] ?? 1);
    const matches = ctx.classes.filter((c) => c.generationYear.generationId === generation.id && c.generationYear.yearLevel === level && (!program || c.programId === program.id)
      && normalizePlace(c.name) === normalizePlace(classText.replace(/^class\s+/i, "")));
    if (matches.length === 1) classId = matches[0].id;
    else issues.push({ field: "className", severity: "warning", message: `Class “${classText}” was ${matches.length ? "found in several programs" : "not found"} for Year ${level}. The student will not be assigned to a class.` });
  }

  // Excel stores 012 345 678 as a number and drops the leading zero.
  const phone = (key: string) => value(key).replace(/^(?=[1-9]\d{7,8}$)/, "0");
  const whole = (s: string) => (/^\d+$/.test(s) ? Number(s) : null);
  const candidate: StudentFormValues = {
    isHistorical: opts.isHistorical, studentCode: value("studentCode"),
    firstNameEn: en.first, lastNameEn: en.last, firstNameKm: km.first, lastNameKm: km.last,
    gender: parsed("gender", parseGender, "gender"), dateOfBirth: parsed("dateOfBirth", parseDate, "date (use day/month/year)"),
    nationality: value("nationality"), phone: phone("phone"), email: value("email"), maritalStatus: parsed("maritalStatus", parseMarital, "marital status"),
    permanent: { provinceCode: province, districtCode: district, communeCode: commune, villageCode: village, residenceType: parsed("residenceType", parseResidence, "residence type") },
    birth: birthProvince ? { provinceCode: birthProvince } : null,
    current: currentProvince || value("currentAddress") ? { provinceCode: currentProvince, addressLine: value("currentAddress") } : null,
    previousSchool: value("previousSchool"), educationLevel: parsed("educationLevel", parseEducation, "education level"), highSchoolYear: parsed("highSchoolYear", whole, "year"),
    educationBackground: value("educationBackground"),
    family: Object.fromEntries(IMPORT_FIELDS.filter((x) => x.sensitive).map((x) => [x.key, x.key === "emergencyPhone" ? phone(x.key) : value(x.key)])) as StudentFormValues["family"],
    generationId: generation?.id ?? "00000000-0000-4000-8000-000000000000", programId: program?.id ?? null, classId,
    admissionDate: parsed("admissionDate", parseDate, "date (use day/month/year)"),
    status: parsed("status", parseStatus, `status (${Object.values(STATUS).join(", ")})`) ?? (generation?.status === "COMPLETED" || (opts.isHistorical && newGeneration !== null && generationPhase(ctx.years, newGeneration - DURATION, DURATION) === "COMPLETED") ? "GRADUATED" : "ACTIVE"),
    scholarship: value("scholarship"), admissionNotes: value("admissionNotes"),
  };

  let result = studentSchema.safeParse(candidate);
  if (!result.success && opts.isHistorical) {
    const loose = candidate as Record<string, unknown>;
    for (const issue of result.error.issues) {
      const key = String(issue.path[0]);
      if (["phone", "email", "dateOfBirth", "highSchoolYear"].includes(key)) { loose[key] = null; issues.push({ field: key, severity: "warning", message: `${issue.message}. It will be left empty.` }); }
      else if (key === "family" && issue.path[1]) { (loose.family as Record<string, unknown>)[String(issue.path[1])] = null; issues.push({ field: String(issue.path[1]), severity: "warning", message: `${issue.message}. It will be left empty.` }); }
    }
    result = studentSchema.safeParse(candidate);
  }
  if (!result.success)
    for (const issue of result.error.issues) {
      const field = String(issue.path.at(-1) ?? "");
      if (!issues.some((i) => i.field === field && i.severity === "error")) issues.push({ field, severity: "error", message: issue.message });
    }
  return { row, input: result.success && !issues.some((i) => i.severity === "error") ? result.data : null, newGeneration: generation ? null : newGeneration, issues };
}

async function checkAll(rows: Row[], opts: ImportOptions): Promise<Checked[]> {
  const ctx = await loadContext();
  const villages = new Map<string, string>();
  if (Object.values(opts.mapping).includes("village"))
    for (const v of await db.village.findMany()) for (const n of [v.nameEn, v.nameKm]) villages.set(`${v.communeCode}|${normalizePlace(n)}`, v.code);
  const codes = new Map<string, number>(), people = new Map<string, number>();
  return rows.map((row) => {
    const checked = checkRow(row, opts, ctx, villages);
    const { input } = checked;
    if (!input) return checked;
    const code = input.studentCode?.toLowerCase(), keys = personKeys(input, input.dateOfBirth);
    const known = keys.map((k) => ctx.people.get(k)).find(Boolean), repeated = keys.map((k) => people.get(k)).find(Boolean);
    const duplicate = code && ctx.codes.has(code) ? `Student code ${input.studentCode} is already registered`
      : code && codes.has(code) ? `Same student code as row ${codes.get(code)}`
        : known ? `Same name and date of birth as registered student ${known}`
          : repeated ? `Same name and date of birth as row ${repeated}` : null;
    if (duplicate) return { ...checked, input: null, issues: [...checked.issues, { field: "studentCode", severity: "duplicate" as const, message: duplicate }] };
    if (code) codes.set(code, row.n);
    for (const k of keys) people.set(k, row.n);
    return checked;
  });
}

function summarize(checked: Checked[]) {
  const duplicates = checked.filter((c) => c.issues.some((i) => i.severity === "duplicate")).length;
  const ready = checked.filter((c) => c.input).length;
  return { total: checked.length, ready, duplicates, failed: checked.length - ready - duplicates, withWarnings: checked.filter((c) => c.input && c.issues.length).length };
}
const toErrors = (jobId: string, checked: Checked[]) =>
  checked.flatMap((c) => c.issues.map((i) => ({ jobId, row: c.row.n, field: i.field && (IMPORT_FIELDS.find((x) => x.key === i.field)?.label ?? i.field), severity: i.severity, message: i.message })));

export async function validateImport(id: string, opts: ImportOptions, user: CurrentUser) {
  const job = await load(id, user);
  if (job.status !== "UPLOADED" && job.status !== "VALIDATED") throw conflict("This import has already been processed");
  const fields = Object.values(opts.mapping);
  if (new Set(fields).size !== fields.length) throw badRequest("Two columns are mapped to the same field");
  if (fields.some((f) => !IMPORT_FIELDS.some((x) => x.key === f))) throw badRequest("Unknown field in the mapping");
  if (!fields.some((f) => /Name(En|Km)$/.test(f))) throw badRequest("Map at least one name column");
  if (!opts.generationId && !fields.includes("generation")) throw badRequest("Select a target generation, or map the generation column");
  if (fields.some((f) => IMPORT_FIELDS.find((x) => x.key === f)?.sensitive) && !can(user, "students.view_family")) throw badRequest("You cannot import family information");

  const checked = await checkAll(job.rows as unknown as Row[], opts);
  const errors = toErrors(id, checked);
  await db.$transaction([
    db.importError.deleteMany({ where: { jobId: id } }),
    db.importError.createMany({ data: errors }),
    db.importJob.update({ where: { id }, data: { status: "VALIDATED", generationId: opts.generationId, isHistorical: opts.isHistorical, mapping: opts.mapping } }),
  ]);
  return { ...summarize(checked), blank: job.skipped, issues: errors.slice(0, 300).map(({ jobId: _job, ...e }) => e), issueCount: errors.length };
}

// ───────────── Processing ─────────────
export async function processImport(id: string, user: CurrentUser) {
  const job = await load(id, user);
  // Claims the job, so a double click or second tab cannot import the file twice.
  const claimed = await db.importJob.updateMany({ where: { id, status: "VALIDATED" }, data: { status: "PROCESSING" } });
  if (!claimed.count) throw conflict("This import has already been processed");
  const rows = job.rows as unknown as Row[];
  const opts: ImportOptions = { generationId: job.generationId, isHistorical: job.isHistorical, mapping: job.mapping as Mapping };
  let imported = 0;
  try {
    // Checked again: the database may have changed since the preview.
    const checked = await checkAll(rows, opts);
    const created = new Map<number, string>();
    const known = await knownYears();
    for (const year of new Set(checked.flatMap((c) => (c.input && c.newGeneration ? [c.newGeneration] : [])))) {
      const generation = await db.$transaction(async (tx) =>
        (await tx.generation.findUnique({ where: { graduationYear: year } })) ??
        createGenerationTx(tx, { intakeYear: year - DURATION, name: null, durationYears: DURATION, status: generationPhase(known, year - DURATION, DURATION), gradingSchemeId: null, notes: null }, user));
      created.set(year, generation.id);
    }
    for (const c of checked) {
      if (!c.input) continue;
      const input = c.newGeneration ? { ...c.input, generationId: created.get(c.newGeneration)! } : c.input;
      try {
        await db.$transaction((tx) => createStudentTx(tx, input, user, "import"));
        imported++;
      } catch (e) {
        if (!(e instanceof AppError)) console.error(e);
        c.input = null;
        c.issues.push({ field: null, severity: "error", message: e instanceof AppError ? e.message : "The record could not be saved" });
      }
    }
    const { duplicates, failed } = summarize(checked);
    const rejected = checked.filter((c) => !c.input).map((c) => c.row);
    await db.$transaction(async (tx) => {
      await tx.importError.deleteMany({ where: { jobId: id } });
      await tx.importError.createMany({ data: toErrors(id, checked) });
      // Only rejected rows are kept, for the error report. Imported ones now live in `students`.
      await tx.importJob.update({ where: { id }, data: { status: "COMPLETED", imported, failed, duplicates, rows: rejected as unknown as Prisma.InputJsonValue, completedAt: new Date() } });
      await audit(tx, user, "import", "import_job", id, { fileName: job.fileName, imported, failed, duplicates, skipped: job.skipped });
    });
    return { id, total: job.total, imported, failed, duplicates, skipped: job.skipped };
  } catch (e) {
    await db.importJob.update({ where: { id }, data: { status: "FAILED", imported, completedAt: new Date() } });
    throw e;
  }
}

export const listImports = (user: CurrentUser) =>
  db.importJob.findMany({
    where: { OR: [{ status: { in: ["COMPLETED", "FAILED", "PROCESSING"] } }, { createdById: user.id }] }, orderBy: { createdAt: "desc" }, take: 50,
    select: { id: true, fileName: true, status: true, isHistorical: true, total: true, imported: true, failed: true, duplicates: true, skipped: true, createdById: true, createdByName: true, createdAt: true, generation: { select: { name: true } } },
  });
export type ImportRow = Awaited<ReturnType<typeof listImports>>[number];

export async function deleteImport(id: string, user: CurrentUser) {
  const job = await load(id, user);
  if (job.status !== "UPLOADED" && job.status !== "VALIDATED") throw conflict("Processed imports are kept as a record");
  await db.importJob.delete({ where: { id } });
}

/** The rejected rows in their original layout plus a "Problem" column, ready to correct and upload again. */
export async function importErrorReport(id: string, user: CurrentUser) {
  const job = await load(id, user);
  const errors = Map.groupBy(await db.importError.findMany({ where: { jobId: id }, orderBy: { row: "asc" } }), (e) => e.row);
  const headers = job.headers as string[], rows = (job.rows as unknown as Row[]).filter((r) => errors.has(r.n));
  return {
    name: `import-errors-${job.fileName.replace(/\.[^.]+$/, "")}.xlsx`,
    buffer: await workbookBuffer([
      {
        name: "Rejected rows",
        columns: [{ key: "n", label: "Row", type: "number" }, { key: "problem", label: "Problem", type: "text", width: 60 }, ...headers.map((h, i) => ({ key: `c${i}`, label: h, type: "text" as const }))],
        rows: rows.map((r) => ({ n: r.n, problem: errors.get(r.n)!.map((e) => `${e.field ? `${e.field}: ` : ""}${e.message}`).join("; "), ...Object.fromEntries(r.v.map((v, i) => [`c${i}`, v])) })),
      },
      {
        name: "All messages",
        columns: [{ key: "row", label: "Row", type: "number" }, { key: "severity", label: "Type", type: "text" }, { key: "field", label: "Field", type: "text", width: 30 }, { key: "message", label: "Message", type: "text", width: 80 }],
        rows: [...errors.values()].flat().map((e) => ({ row: e.row, severity: e.severity, field: e.field, message: e.message })),
      },
    ]),
  };
}

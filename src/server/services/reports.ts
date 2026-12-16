import { EMPLOYED_STATUSES } from "@/lib/labels";
import type { StudentFilters } from "@/lib/filters";
import { mean } from "@/lib/grading";
import { REPORTS, type GroupBy, type ReportKey } from "@/lib/reports";
import { percent } from "@/lib/utils";
import { can, type CurrentUser } from "../auth";
import { today } from "../dates";
import { db } from "../db";
import { badRequest, forbidden } from "../errors";
import { countIf, groupFacts, loadFacts, loadNames, split, type Dimension, type Fact } from "./analytics";
import { courseResults } from "./results";
import { buildStudentWhere } from "./student-query";

export type ColumnType = "text" | "number" | "percent" | "money";
export type Column = { key: string; label: string; type: ColumnType };
export type Cell = string | number | null;
export type ReportRow = { cells: Record<string, Cell>; drill?: Record<string, string> };
export type Report = {
  key: ReportKey;
  title: string;
  groupBy: GroupBy | null;
  columns: Column[];
  rows: ReportRow[];
  summary: { label: string; value: Cell; type: ColumnType }[];
  /** `stacked` series must add up to a whole; otherwise bars sit side by side. */
  chart: { type: "bar" | "stacked"; x: string; series: { key: string; label: string }[]; unit: "number" | "percent" } | null;
};

const num = (key: string, label: string): Column => ({ key, label, type: "number" });
const pct = (key: string, label: string): Column => ({ key, label, type: "percent" });
const text = (key: string, label: string): Column => ({ key, label, type: "text" });
const DIMENSION_LABEL: Record<string, string> = {
  generation: "Generation", program: "Program", province: "Province", district: "District", gender: "Gender", status: "Status", age: "Age group", course: "Course", class: "Class", company: "Company",
};
const GENDER_SERIES = [{ key: "male", label: "Male" }, { key: "female", label: "Female" }, { key: "other", label: "Other / not recorded" }];
const isEmployed = (status: string | undefined) => (EMPLOYED_STATUSES as readonly string[]).includes(status ?? "");

export async function runReport(key: ReportKey, requestedGroup: string | null, filters: StudentFilters, user: CurrentUser): Promise<Report> {
  const def = REPORTS[key];
  const groupBy = (requestedGroup || def.groupBy[0] || null) as GroupBy | null;
  if (groupBy && !(def.groupBy as readonly string[]).includes(groupBy)) throw badRequest("This report cannot be grouped that way");
  if (key === "academic" && !can(user, "results.view")) throw forbidden();
  if ((key === "internship" || key === "employment") && !can(user, "careers.view")) throw forbidden();

  const where = buildStudentWhere(filters, user);
  const base = { key, title: def.title, groupBy };
  const basis = filters.provinceBasis;
  const names = await loadNames();
  const first = text("label", DIMENSION_LABEL[groupBy ?? "class"]);

  const grouped = async (columns: Column[], cells: (facts: Fact[], all: Fact[]) => Record<string, Cell>, chart: Report["chart"], summary: (facts: Fact[]) => Report["summary"]): Promise<Report> => {
    const facts = await loadFacts(where, basis);
    const lead = groupBy === "district" ? [first, text("province", "Province")] : [first];
    const rows = groupFacts(facts, groupBy as Dimension, names).map((g) => ({
      cells: { label: g.label, ...(groupBy === "district" ? { province: names.provinces.find((p) => p.code === g.key.slice(0, 2))?.nameEn ?? null } : {}), ...cells(g.facts, facts) },
      // The "not recorded" age group has no equivalent list filter.
      drill: Object.keys(g.filter).length ? g.filter : undefined,
    }));
    if (groupBy === "province" || groupBy === "district") rows.sort((a, b) => Number((b.cells as Record<string, Cell>).total) - Number((a.cells as Record<string, Cell>).total));
    return { ...base, columns: [...lead, ...columns], rows, summary: summary(facts), chart };
  };
  const genderCells = (facts: Fact[]) => { const s = split(facts); return { ...s, other: s.total - s.male - s.female }; };
  const genderColumns = [num("total", "Students"), num("male", "Male"), num("female", "Female"), num("other", "Other / not recorded")];
  const genderSummary = (facts: Fact[]): Report["summary"] => {
    const s = split(facts);
    return [
      { label: "Students", value: s.total, type: "number" }, { label: "Male", value: s.male, type: "number" }, { label: "Female", value: s.female, type: "number" },
      { label: "Female share", value: percent(s.female, s.total), type: "percent" },
    ];
  };
  const stacked: Report["chart"] = { type: "stacked", x: "label", series: GENDER_SERIES, unit: "number" };
  const is = (status: string) => (f: Fact) => f.status === status;

  switch (key) {
    case "enrollment":
    case "program":
      return grouped(
        [...genderColumns, num("active", "Active"), num("graduated", "Graduated"), num("droppedOut", "Dropped out"), pct("share", "% of total")],
        (f, all) => ({ ...genderCells(f), active: countIf(f, is("ACTIVE")), graduated: countIf(f, is("GRADUATED")), droppedOut: countIf(f, is("DROPPED_OUT")), share: percent(f.length, all.length) }),
        stacked, genderSummary);
    case "gender":
    case "province":
    case "district":
    case "age":
      return grouped(
        [...genderColumns, pct("femaleShare", "% female"), pct("share", "% of total")],
        (f, all) => { const g = genderCells(f); return { ...g, femaleShare: percent(g.female, g.total), share: percent(f.length, all.length) }; },
        stacked, genderSummary);
    case "graduation":
      return grouped(
        [num("total", "Students"), num("graduated", "Graduated"), num("active", "Still studying"), num("droppedOut", "Dropped out"), num("otherStatus", "Other"), pct("rate", "Graduation rate"), pct("dropRate", "Dropout rate")],
        (f) => {
          const graduated = countIf(f, is("GRADUATED")), active = countIf(f, is("ACTIVE")), droppedOut = countIf(f, is("DROPPED_OUT"));
          return { total: f.length, graduated, active, droppedOut, otherStatus: f.length - graduated - active - droppedOut, rate: percent(graduated, f.length), dropRate: percent(droppedOut, f.length) };
        },
        { type: "stacked", x: "label", unit: "number", series: [{ key: "graduated", label: "Graduated" }, { key: "droppedOut", label: "Dropped out" }, { key: "active", label: "Still studying" }, { key: "otherStatus", label: "Other" }] },
        (f) => [
          { label: "Students", value: f.length, type: "number" }, { label: "Graduated", value: countIf(f, is("GRADUATED")), type: "number" },
          { label: "Graduation rate", value: percent(countIf(f, is("GRADUATED")), f.length), type: "percent" }, { label: "Dropout rate", value: percent(countIf(f, is("DROPPED_OUT")), f.length), type: "percent" },
        ]);
    case "generation": {
      const showScores = can(user, "results.view");
      const results = showScores ? await courseResults(where) : [];
      const report = await grouped(
        [num("total", "Students"), num("male", "Male"), num("female", "Female"), pct("femaleShare", "% female"), num("graduated", "Graduated"), pct("rate", "Graduation rate"), pct("dropRate", "Dropout rate"),
          ...(showScores ? [pct("average", "Average score")] : [])],
        (f) => {
          const s = split(f), graduated = countIf(f, is("GRADUATED"));
          const scores = results.filter((r) => r.offering.generationYear.generationId === f[0].generationId).map((r) => r.percent);
          return { ...s, femaleShare: percent(s.female, s.total), graduated, rate: percent(graduated, s.total), dropRate: percent(countIf(f, is("DROPPED_OUT")), s.total), ...(showScores ? { average: mean(scores) } : {}) };
        },
        { type: "bar", x: "label", series: [{ key: "rate", label: "Graduation rate" }, { key: "dropRate", label: "Dropout rate" }], unit: "percent" }, genderSummary);
      return report;
    }
    case "class": {
      const classes = await db.class.findMany({
        where: { enrollments: { some: { student: where } }, ...(filters.classId ? { id: filters.classId } : {}) },
        orderBy: [{ generationYear: { generation: { intakeYear: "asc" } } }, { generationYear: { yearLevel: "asc" } }, { program: { code: "asc" } }, { name: "asc" }],
        include: {
          program: true, generationYear: { include: { generation: true } },
          enrollments: { where: { status: { in: ["ACTIVE", "COMPLETED"] }, student: where }, select: { student: { select: { gender: true } } } },
        },
      });
      const rows = classes.map((c) => {
        const male = c.enrollments.filter((e) => e.student.gender === "MALE").length, female = c.enrollments.filter((e) => e.student.gender === "FEMALE").length, total = c.enrollments.length;
        return {
          cells: {
            label: `${c.program.code} ${c.name}`, generation: c.generationYear.generation.name, year: `Year ${c.generationYear.yearLevel}`, room: c.room,
            total, male, female, other: total - male - female, capacity: c.capacity, fill: c.capacity ? percent(total, c.capacity) : null,
            axis: `${c.generationYear.generation.graduationYear} Y${c.generationYear.yearLevel} ${c.program.code} ${c.name}`,
          },
          drill: { classId: c.id },
        };
      });
      const total = rows.reduce((s, r) => s + r.cells.total, 0);
      return {
        ...base, rows,
        columns: [first, text("generation", "Generation"), text("year", "Year"), text("room", "Room"), ...genderColumns, num("capacity", "Capacity"), pct("fill", "% full")],
        summary: [{ label: "Classes", value: rows.length, type: "number" }, { label: "Class places filled", value: total, type: "number" }, { label: "Average class size", value: rows.length ? mean(rows.map((r) => r.cells.total)) : null, type: "number" }],
        chart: { ...stacked, x: "axis" },
      };
    }
    case "academic": {
      const results = await courseResults(where);
      const label = (r: (typeof results)[number]) => {
        const g = r.offering.generationYear;
        if (groupBy === "class") return r.class ? `${g.generation.graduationYear} Y${g.yearLevel} ${r.offering.program.code} ${r.class.name}` : "No class";
        if (groupBy === "generation") return g.generation.name;
        if (groupBy === "program") return r.offering.program.code;
        return `${r.offering.course.code} ${r.offering.course.name}`;
      };
      const drillFor = (r: (typeof results)[number]): Record<string, string> | undefined =>
        groupBy === "class" ? (r.class ? { classId: r.class.id } : undefined)
          : groupBy === "generation" ? { generationId: r.offering.generationYear.generationId }
            : groupBy === "program" ? { programId: r.offering.programId } : undefined;
      const rows = [...Map.groupBy(results, label)].sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })).map(([name, rs]) => {
        const scores = rs.map((r) => r.percent);
        return {
          cells: {
            label: name, students: new Set(rs.map((r) => r.studentId)).size, results: rs.length, average: mean(scores), highest: Math.max(...scores), lowest: Math.min(...scores),
            passRate: percent(rs.filter((r) => r.grade?.passed).length, rs.length),
          },
          drill: drillFor(rs[0]),
        };
      });
      return {
        ...base, rows,
        columns: [first, num("students", "Students"), num("results", "Results"), pct("average", "Average"), pct("highest", "Highest"), pct("lowest", "Lowest"), pct("passRate", "Pass rate")],
        summary: [
          { label: "Completed results", value: results.length, type: "number" }, { label: "Average", value: mean(results.map((r) => r.percent)), type: "percent" },
          { label: "Pass rate", value: results.length ? percent(results.filter((r) => r.grade?.passed).length, results.length) : null, type: "percent" },
        ],
        chart: { type: "bar", x: "label", series: [{ key: "average", label: "Average" }], unit: "percent" },
      };
    }
    case "internship": {
      const internships = await db.internship.findMany({ where: { archivedAt: null, student: where }, select: { studentId: true, company: true, startDate: true, endDate: true } });
      const now = today();
      const current = new Set(internships.filter((i) => i.startDate && i.startDate <= now && (!i.endDate || i.endDate >= now)).map((i) => i.studentId));
      const ever = new Set(internships.map((i) => i.studentId));
      const summary: Report["summary"] = [
        { label: "Students with an internship", value: ever.size, type: "number" }, { label: "In internship now", value: current.size, type: "number" },
        { label: "Companies", value: new Set(internships.map((i) => i.company.trim().toLowerCase())).size, type: "number" },
      ];
      const chart: Report["chart"] = { type: "bar", x: "label", series: [{ key: "interned", label: "Had an internship" }, { key: "current", label: "In internship now" }], unit: "number" };
      if (groupBy === "company") {
        const rows = [...Map.groupBy(internships, (i) => i.company.trim())].map(([label, list]) => ({
          cells: { label, interned: new Set(list.map((i) => i.studentId)).size, current: new Set(list.filter((i) => current.has(i.studentId)).map((i) => i.studentId)).size },
        })).sort((a, b) => b.cells.interned - a.cells.interned);
        return { ...base, columns: [first, num("interned", "Students"), num("current", "In internship now")], rows, summary, chart };
      }
      return grouped(
        [num("total", "Students"), num("interned", "Had an internship"), num("current", "In internship now"), pct("rate", "% with internship")],
        (f) => { const interned = countIf(f, (x) => ever.has(x.id)); return { total: f.length, interned, current: countIf(f, (x) => current.has(x.id)), rate: percent(interned, f.length) }; },
        chart, () => summary);
    }
    case "employment": {
      const showSalary = can(user, "employment.view_salary");
      const records = await db.employmentRecord.findMany({ where: { archivedAt: null, isCurrent: true, student: where }, select: { studentId: true, status: true, salary: showSalary } });
      const byStudent = new Map(records.map((r) => [r.studentId, r]));
      const status = (f: Fact) => byStudent.get(f.id)?.status;
      const cells = (all: Fact[]) => {
        const graduates = all.filter(is("GRADUATED"));
        const tracked = countIf(graduates, (f) => Boolean(status(f))), employed = countIf(graduates, (f) => isEmployed(status(f)));
        const salaries = graduates.flatMap((f) => { const s = byStudent.get(f.id)?.salary; return s != null ? [Number(s)] : []; });
        return {
          total: graduates.length, tracked, fullTime: countIf(graduates, (f) => status(f) === "FULL_TIME"), employed, looking: countIf(graduates, (f) => status(f) === "LOOKING"),
          rate: tracked ? percent(employed, tracked) : null, ...(showSalary ? { salary: mean(salaries) } : {}),
        };
      };
      return grouped(
        [num("total", "Graduates"), num("tracked", "With follow-up"), num("employed", "Employed"), num("fullTime", "Full-time"), num("looking", "Looking for a job"), pct("rate", "Employment rate"),
          ...(showSalary ? [{ key: "salary", label: "Average salary (USD)", type: "money" as const }] : [])],
        cells, { type: "bar", x: "label", series: [{ key: "rate", label: "Employment rate" }], unit: "percent" },
        (f) => { const c = cells(f); return [{ label: "Graduates", value: c.total, type: "number" }, { label: "With follow-up", value: c.tracked, type: "number" }, { label: "Employment rate", value: c.rate, type: "percent" }, { label: "Looking for a job", value: c.looking, type: "number" }]; });
    }
  }
}

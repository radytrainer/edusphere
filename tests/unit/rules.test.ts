import { describe, expect, it } from "vitest";
import { parseFilters } from "@/lib/filters";
import { finalPercent, gpa, gradeFor, mean } from "@/lib/grading";
import { suggestMapping } from "@/lib/import-fields";
import { offeringSchema, studentSchema } from "@/lib/schemas";
import { datesFor, findOverlap, moveDay, spreadDates, yearName } from "@/lib/school-year";
import { ageFrom } from "@/lib/utils";
import { csvBuffer } from "@/server/services/excel";
import { parseDate, parseGender, parseStatus, parseTable } from "@/server/services/import-parse";

const defs = [{ id: "a", weight: 30, maxScore: 50 }, { id: "b", weight: 70, maxScore: 100 }];
const scheme = { name: "S", passMark: 50, rules: [{ letter: "F", minPercent: 0, gradePoint: 0, description: null }, { letter: "A", minPercent: 85, gradePoint: 4, description: null }, { letter: "C", minPercent: 50, gradePoint: 2, description: null }] };

describe("grading", () => {
  it("weights assessments with different maximum scores", () => expect(finalPercent(defs, { a: 25, b: 80 })).toEqual({ percent: 71, complete: true }));
  it("keeps zero apart from not yet scored", () => {
    expect(finalPercent(defs, { a: 0, b: 100 })).toEqual({ percent: 70, complete: true });
    expect(finalPercent(defs, { b: 100 })).toEqual({ percent: 100, complete: false });
    expect(finalPercent(defs, {})).toBeNull();
  });
  it("uses the highest matching grade at the boundary", () => {
    expect(gradeFor(85, scheme)?.letter).toBe("A");
    expect(gradeFor(84.99, scheme)?.letter).toBe("C");
    expect(gradeFor(49.99, scheme)).toMatchObject({ letter: "F", passed: false });
  });
  it("weights GPA by credits and handles no data", () => {
    expect(gpa([{ credits: 4, gradePoint: 4 }, { credits: 2, gradePoint: 1 }])).toBe(3);
    expect(gpa([])).toBeNull();
    expect(mean([])).toBeNull();
  });
});

describe("import parsing", () => {
  it.each([["15/06/2005", "2005-06-15"], ["2005-06-15", "2005-06-15"], ["5-Mar-2004", "2004-03-05"], ["១៥/០៦/២០០៥", "2005-06-15"]])("reads the date %s", (raw, iso) => expect(parseDate(raw)).toBe(iso));
  it.each(["31/02/2005", "13/13/2005", "soon"])("rejects the date %s", (raw) => expect(parseDate(raw)).toBeNull());
  it("reads Khmer and short values", () => {
    expect(parseGender("ស្រី")).toBe("FEMALE");
    expect(parseGender("M")).toBe("MALE");
    expect(parseGender("x")).toBeNull();
    expect(parseStatus("dropped out")).toBe("DROPPED_OUT");
  });
  it("matches English and Khmer headers", () => expect(suggestMapping(["Student ID", "ឈ្មោះ", "Sex", "ខេត្ត", "Shoe size"])).toEqual({ 0: "studentCode", 1: "fullNameKm", 2: "gender", 3: "province" }));
  it("finds the header below a title, keeps row numbers and skips blank rows", () => {
    const t = parseTable("a.csv", Buffer.from("My school,,\n\nName,Sex\nSok Dara,M\n,\nចាន់ មុំ,F\n"));
    expect(t.headers.slice(0, 2)).toEqual(["Name", "Sex"]);
    expect(t.rows.map((r) => r.n)).toEqual([4, 6]);
    expect(t.blank).toBe(1);
  });
  it("rejects files that are not what their name says", () => {
    expect(() => parseTable("a.xlsx", Buffer.from("MZ not excel"))).toThrow(/not a valid Excel/);
    expect(() => parseTable("a.exe", Buffer.from("x"))).toThrow(/Upload/);
    expect(() => parseTable("a.csv", Buffer.from([0x4e, 0x2c, 0xe9, 0x0a]))).toThrow(/UTF-8/);
  });
});

describe("validation", () => {
  const base = { generationId: "3f2b8a52-6a0e-4c8f-9d7c-0d2f6f1b2a33", firstNameEn: "A", lastNameEn: "B" };
  it("asks less of historical records", () => {
    expect(studentSchema.safeParse(base).success).toBe(false);
    expect(studentSchema.safeParse({ ...base, isHistorical: true }).success).toBe(true);
    expect(studentSchema.safeParse({ ...base, lastNameEn: "", isHistorical: true }).success).toBe(true);
  });
  it("rejects a district outside its province", () => {
    const r = studentSchema.safeParse({ ...base, isHistorical: true, permanent: { provinceCode: "01", districtCode: "0204" } });
    expect(r.success).toBe(false);
  });
  it("needs weights that add up to 100", () => {
    const id = base.generationId, o = { generationYearId: id, programId: id, courseId: id, termId: id, credits: 3 };
    expect(offeringSchema.safeParse({ ...o, assessments: [{ name: "A", weight: 60, maxScore: 100 }] }).success).toBe(false);
    expect(offeringSchema.safeParse({ ...o, assessments: [{ name: "A", weight: 60, maxScore: 100 }, { name: "B", weight: 40, maxScore: 20 }] }).success).toBe(true);
  });
  it("reads filters from the URL and rejects bad ids", () => {
    expect(parseFilters(new URLSearchParams("gender=MALE,none&ageMin=18"))).toMatchObject({ gender: ["MALE", "none"], ageMin: 18, archived: false, provinceBasis: "PERMANENT" });
    expect(() => parseFilters(new URLSearchParams("generationId=1;drop"))).toThrow();
  });
});

describe("school years", () => {
  const y2026 = { year: 2026, startDate: "2026-11-02", endDate: "2027-08-31" };
  it("names a year after its dates", () => {
    expect(yearName(y2026)).toBe("2026–2027");
    expect(yearName({ startDate: "2026-01-05", endDate: "2026-12-20" })).toBe("2026");
  });
  it("copies the nearest recorded year for a new one", () => {
    const known = [{ year: 2020, startDate: "2020-01-01", endDate: "2020-12-31" }, y2026];
    expect(datesFor(known, 2027)).toEqual({ year: 2027, startDate: "2027-11-02", endDate: "2028-08-31" });
    expect(datesFor(known, 2021).startDate).toBe("2021-01-01");
    expect(datesFor(known, 2026)).toEqual(y2026);
    expect(datesFor([], 2005).startDate).toBe("2005-01-01");
  });
  it("applies dates to later years only and finds overlaps", () => {
    const known = [2025, 2026, 2027].map((year) => ({ year, startDate: `${year}-01-01`, endDate: `${year}-12-31` }));
    expect(spreadDates(known, y2026, "later").map((y) => y.year)).toEqual([2026, 2027]);
    expect(findOverlap(known)).toBeNull();
    expect(findOverlap([known[0], y2026, known[2]])?.map((y) => y.year)).toEqual([2026, 2027]);
  });
  it("keeps a day at the same place in a moved year", () => {
    expect(moveDay("2026-01-01", { startDate: "2026-01-01", endDate: "2026-12-31" }, y2026)).toBe("2026-11-02");
    expect(moveDay("2026-12-31", { startDate: "2026-01-01", endDate: "2026-12-31" }, y2026)).toBe("2027-08-31");
  });
});

it("counts age by birthday", () => {
  expect(ageFrom("2005-06-15", "2026-06-14")).toBe(20);
  expect(ageFrom("2005-06-15", "2026-06-15")).toBe(21);
});

it("neutralises formulas in CSV but keeps phone numbers and Khmer", () => {
  const out = csvBuffer([{ key: "v", label: "Value", type: "text" }], [{ v: '=HYPERLINK("x")' }, { v: "+855 12 345 678" }, { v: "ភ្នំពេញ, \"x\"" }]).toString();
  expect(out).toContain("'=HYPERLINK");
  expect(out).toContain("+855 12 345 678");
  expect(out).not.toContain("'+855");
  expect(out).toContain('"ភ្នំពេញ, ""x"""');
});

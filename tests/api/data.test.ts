import ExcelJS from "exceljs";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, person, school, type Any, type Client } from "./client";

let a: Client;
beforeAll(async () => { a = await admin(); });
const upload = async (name: string, content: string | Buffer) => {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(Buffer.from(content as string))], name));
  return a.call("POST", "/imports", form);
};
const opts = (u: Any, over: Record<string, unknown> = {}) => ({ generationId: null, isHistorical: false, mapping: u.mapping, ...over });

describe("grades", () => {
  it("calculates results, grading and the academic report from scores", async () => {
    const s = await school(a, 2024, "GRA");
    const { id: courseId } = await a.post("/courses", { code: "C1", name: "Course one", description: "" });
    const { id: termId } = await a.post("/terms", { academicYearId: s.y1.academicYearId, name: "Term 1", sequence: 1, startDate: "", endDate: "" });
    const base = { generationYearId: s.y1.id, programId: s.programId, courseId, termId, credits: 3 };
    expect((await a.call("POST", "/offerings", { ...base, assessments: [{ name: "Quiz", weight: 90, maxScore: 100 }] })).status).toBe(400);
    const { id: offering } = await a.post("/offerings", { ...base, assessments: [{ name: "Quiz", weight: 40, maxScore: 50 }, { name: "Exam", weight: 60, maxScore: 100 }] });
    const ids: string[] = []; for (let i = 0; i < 3; i++) ids.push((await a.post("/students", person(s.generationId, { programId: s.programId }))).id);
    const book = await a.get(`/offerings/${offering}/scores`), [quiz, exam] = ["Quiz", "Exam"].map((n) => book.offering.assessments.find((x: Any) => x.name === n).id);
    const score = (studentId: string, assessmentId: string, v: number | null) => ({ studentId, assessmentId, score: v });
    expect((await a.call("PUT", `/offerings/${offering}/scores`, { scores: [score(ids[0], quiz, 51)] })).status).toBe(400);
    const outsider = await a.post("/students", person((await school(a, 2025, "OUT")).generationId));
    expect((await a.call("PUT", `/offerings/${offering}/scores`, { scores: [score(outsider.id, quiz, 10)] })).status).toBeGreaterThanOrEqual(400);
    await a.put(`/offerings/${offering}/scores`, { scores: [score(ids[0], quiz, 45), score(ids[0], exam, 90), score(ids[1], quiz, 20), score(ids[1], exam, 30), score(ids[2], quiz, 50)] });
    const t = await a.get(`/students/${ids[0]}/transcript`);
    expect(JSON.stringify(t)).toContain('"percent":90');
    expect(JSON.stringify(t)).toContain('"A"');
    // 90% and 34%; the third student is not finished and must not count.
    const report = await a.get(`/reports/academic?generationId=${s.generationId}`);
    expect(Object.fromEntries(report.summary.map((x: Any) => [x.label, x.value]))).toEqual({ "Completed results": 2, Average: 62, "Pass rate": 50 });
    expect((await a.call("DELETE", `/offerings/${offering}`)).status).toBe(409);
  });
});

describe("import", () => {
  it("checks first, then imports valid rows and reports the rest", async () => {
    await a.post("/programs", { code: "IMP", name: "Import program" });
    const csv = ["Student ID,Full name,Sex,DOB,Generation,Program,Province,District,Phone", "H-1,Sok Dara,M,15/06/1987,2005,IMP,Battambang,,12345678", "H-2,Chan Mom,F,01/02/1988,2005,IMP,ភ្នំពេញ,,", "H-2,Other Person,F,01/02/1986,2005,IMP,,,", "H-4,Bad Date,F,31/02/1988,2005,IMP,,,", "H-5,Wrong Place,M,01/02/1988,2005,IMP,Atlantis,,", ",,,,,,,,", "H-6,Sok Dara,M,15/06/1987,2005,IMP,,,"].join("\n");
    const u = (await upload("old.csv", csv)).data;
    expect(u.total).toBe(6);
    const before = (await a.get("/students")).total;
    const check = await a.post(`/imports/${u.id}/validate`, opts(u));
    expect(check).toMatchObject({ ready: 2, duplicates: 2, failed: 2, blank: 1 });
    expect((await a.get("/students")).total).toBe(before);
    // Two clicks at once must import once.
    const both = await Promise.all([1, 2].map(() => a.call("POST", `/imports/${u.id}/process`)));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(both.find((r) => r.status === 200)!.data).toMatchObject({ total: 7, imported: 2, failed: 2, duplicates: 2, skipped: 1 });
    const g = (await a.get("/generations")).find((x: Any) => x.graduationYear === 2005);
    const list = await a.get(`/students?generationId=${g.id}&sort=code:asc`);
    expect(list.items.map((x: Any) => x.studentCode)).toEqual(["H-1", "H-2"]);
    expect((await a.get(`/students/${list.items[0].id}`)).phone).toBe("012345678");
    const report = await a.call("GET", `/imports/${u.id}/errors`);
    expect(report.status).toBe(200);

    const again = (await upload("old.csv", csv)).data;
    expect(await a.post(`/imports/${again.id}/validate`, opts(again))).toMatchObject({ ready: 0, duplicates: 4 });
  });
  it("keeps historical rows whose details are missing or unreadable", async () => {
    const u = (await upload("h.csv", "Name,DOB,Sex,Generation\nOnlyname,,,2007\nChea Sok,unknown,?,2007\n")).data;
    expect(await a.post(`/imports/${u.id}/validate`, opts(u))).toMatchObject({ ready: 0, failed: 2 });
    expect(await a.post(`/imports/${u.id}/validate`, opts(u, { isHistorical: true }))).toMatchObject({ ready: 2, failed: 0, withWarnings: 2 });
    expect(await a.post(`/imports/${u.id}/process`)).toMatchObject({ imported: 2 });
  });
  it("reads a generation as its graduation year, also from a range", async () => {
    const u = (await upload("g.csv", "Name,DOB,Sex,Generation\nRange One,01/02/1980,M,1997-1999\nRange Two,01/02/1980,F,Generation 1999\n")).data;
    await a.post(`/imports/${u.id}/validate`, opts(u));
    expect(await a.post(`/imports/${u.id}/process`)).toMatchObject({ imported: 2 });
    expect((await a.get("/generations")).find((x: Any) => x.graduationYear === 1999)).toMatchObject({ name: "Generation 1999", intakeYear: 1997, total: 2, status: "COMPLETED" });
    expect((await a.get("/students?q=Range")).items.map((x: Any) => x.studentCode).sort()).toEqual(["1999-0001", "1999-0002"]);
  });
  it("reads real Excel dates and numbers", async () => {
    const book = new ExcelJS.Workbook(), sheet = book.addWorksheet("S");
    sheet.addRow(["Full name", "Sex", "DOB", "Phone", "Generation"]);
    sheet.addRow(["Excel Person", "F", new Date(Date.UTC(1990, 11, 31)), 98765432, 2008]);
    const u = (await upload("x.xlsx", Buffer.from(await book.xlsx.writeBuffer()))).data;
    await a.post(`/imports/${u.id}/validate`, opts(u));
    expect(await a.post(`/imports/${u.id}/process`)).toMatchObject({ imported: 1 });
    const found = (await a.get("/students?q=Excel")).items[0];
    expect(await a.get(`/students/${found.id}`)).toMatchObject({ dateOfBirth: expect.stringMatching(/^1990-12-31/), phone: "098765432" });
  });
  it("rejects dangerous or invalid files", async () => {
    expect((await upload("x.exe", "MZ")).status).toBe(400);
    expect((await upload("x.xlsx", "<html>")).status).toBe(400);
    expect((await upload("x.csv", "")).status).toBe(400);
  });
  it("imports its own template and its own export", async () => {
    const template = await a.call("GET", "/imports/template");
    expect(template.data.subarray(0, 2).toString()).toBe("PK");
    const g = (await a.get("/generations")).find((x: Any) => x.graduationYear === 2005);
    const file = await a.call("GET", `/students/export?format=xlsx&generationId=${g.id}`);
    const u = (await upload("export.xlsx", file.data)).data;
    expect(u.total).toBe(2);
    expect(await a.post(`/imports/${u.id}/validate`, opts(u))).toMatchObject({ duplicates: 2, failed: 0 });
  });
});

describe("uploads", () => {
  it("accepts documents by content, not by name", async () => {
    const s = await school(a, 2010, "DOC"), { id } = await a.post("/students", person(s.generationId));
    const send = (name: string, content: Buffer) => { const f = new FormData(); f.set("category", "Other"); f.set("file", new File([new Uint8Array(content)], name, { type: "application/pdf" })); return a.call("POST", `/students/${id}/documents`, f); };
    expect((await send("fake.pdf", Buffer.from("<script>alert(1)</script>"))).status).toBe(400);
    expect((await send("../../real.pdf", Buffer.from("%PDF-1.4\n%%EOF"))).status).toBe(200);
    const [doc] = (await a.get(`/students/${id}`)).documents, file = await a.call("GET", `/students/${id}/documents/${doc.id}`);
    expect(file.data.toString()).toContain("%PDF");
    expect(file.res.headers.get("content-disposition")).toMatch(/^attachment/);
  });
});

describe("exports and reports", () => {
  it("gives the same totals on the dashboard, list, map and report", async () => {
    const [o, l, m, r] = await Promise.all([a.get("/analytics/overview"), a.get("/students"), a.get("/analytics/map"), a.get("/reports/enrollment")]);
    expect(l.total).toBe(o.totals.total);
    expect(m.total).toBe(o.totals.total);
    expect(m.unrecorded + m.provinces.reduce((n: number, p: Any) => n + p.total, 0)).toBe(m.total);
    expect(r.rows.reduce((n: number, x: Any) => n + x.cells.total, 0)).toBe(o.totals.total);
    expect(o.growth.at(-1).cumulative).toBe(o.totals.total);
    for (const g of o.byGeneration) expect((await a.get(`/students?generationId=${g.key}`)).total, g.label).toBe(g.total);
  });
  it("runs all reports in all formats", async () => {
    for (const key of ["enrollment", "generation", "gender", "province", "district", "age", "program", "class", "academic", "graduation", "internship", "employment"]) {
      expect((await a.get(`/reports/${key}`)).title, key).toBeTruthy();
      for (const [format, magic] of [["xlsx", "PK"], ["pdf", "%PDF"]]) {
        const f = await a.call("GET", `/reports/${key}?format=${format}`);
        expect(f.status, `${key} ${format}`).toBe(200);
        expect(f.data.subarray(0, magic.length).toString()).toBe(magic);
      }
      expect((await a.call("GET", `/reports/${key}?format=csv`)).status, key).toBe(200);
    }
    for (const path of ["/analytics/export?format=pdf", "/analytics/export?format=xlsx", "/students/export?format=pdf", "/students/export?format=csv"]) expect((await a.call("GET", path)).status, path).toBe(200);
  });
  it("calculates the employment rate from graduates with follow-up", async () => {
    const s = await school(a, 2009, "EMP"), ids: string[] = [];
    for (let i = 0; i < 4; i++) ids.push((await a.post("/students", person(s.generationId, { status: "GRADUATED" }))).id);
    for (const [i, status] of [[0, "FULL_TIME"], [1, "LOOKING"]] as const) await a.post("/employment", { studentId: ids[i], status, company: i ? "" : "Firm", position: "", salary: i ? "" : 400, startDate: "", notes: "" });
    const r = await a.get(`/reports/employment?generationId=${s.generationId}`);
    expect(r.rows[0].cells).toMatchObject({ total: 4, tracked: 2, employed: 1, looking: 1, rate: 50 });
  });
});

import { Client as Pg } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { DATABASE_URL } from "../config";
import { admin, person, school, type Any, type Client } from "./client";

let a: Client;
beforeAll(async () => { a = await admin(); });
const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

describe("registration", () => {
  it("gives simultaneous registrations unique consecutive codes", async () => {
    const s = await school(a, 2012, "CON");
    const made = await Promise.all(Array.from({ length: 25 }, () => a.call("POST", "/students", person(s.generationId))));
    expect(made.map((r) => r.status)).toEqual(Array(25).fill(200));
    expect(made.map((r) => r.data.studentCode).sort()).toEqual(Array.from({ length: 25 }, (_, i) => `2014-${String(i + 1).padStart(4, "0")}`));
  });
  it("warns about the same person, even when entered twice at once", async () => {
    const s = await school(a, 2013, "DUP"), same = person(s.generationId, { firstNameEn: "Twin", lastNameEn: "Entry" });
    const codes = (await Promise.all([1, 2, 3].map(() => a.call("POST", "/students", same)))).map((r) => r.status).sort();
    expect(codes).toEqual([200, 409, 409]);
    expect((await a.call("POST", "/students?force=1", same)).status).toBe(200);
  });
  it("stores Khmer names and finds them by any part", async () => {
    const s = await school(a, 2014, "KHM");
    await a.post("/students", person(s.generationId, { firstNameEn: "", lastNameEn: "", firstNameKm: "ស្រីមុំ", lastNameKm: "ចាន់" }));
    const found = await a.get(`/students?q=${encodeURIComponent("ស្រីមុំ ចាន់")}`);
    expect(found.items[0]).toMatchObject({ firstNameKm: "ស្រីមុំ", lastNameKm: "ចាន់" });
  });
  it("keeps historical students with only a name", async () => {
    const s = await school(a, 2001, "OLD");
    const { id } = await a.post("/students", { isHistorical: true, firstNameEn: "Dara", generationId: s.generationId, status: "GRADUATED" });
    expect(await a.get(`/students/${id}`)).toMatchObject({ dateOfBirth: null, gender: null, isHistorical: true, status: "GRADUATED" });
    const o = await a.get(`/analytics/overview?generationId=${s.generationId}`);
    expect(o.totals).toMatchObject({ total: 1, male: 0, female: 0, otherGender: 1, provinces: 0 });
  });
  it("rejects an address whose parts do not belong together", async () => {
    const s = await school(a, 2015, "GEO");
    const r = await a.call("POST", "/students", person(s.generationId, { permanent: { provinceCode: "01", districtCode: "0204" } }));
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.data.fields)).toContain("parent location");
    const unknown = await a.call("POST", "/students", person(s.generationId, { permanent: { provinceCode: "01", districtCode: "0199" } }));
    expect(unknown.status).toBeGreaterThanOrEqual(400);
    expect(unknown.status).toBeLessThan(500);
  });
});

describe("generations", () => {
  it("creates one study year per year and never two for an intake", async () => {
    const s = await school(a, 2016, "GEN");
    expect([s.y1.yearLevel, s.y2.yearLevel]).toEqual([1, 2]);
    expect(await a.get(`/generations/${s.generationId}`)).toMatchObject({ name: "Generation 2018", intakeYear: 2016, graduationYear: 2018 });
    expect([s.y1.academicYear.year, s.y2.academicYear.year]).toEqual([2016, 2017]);
    expect((await a.call("POST", "/generations", { intakeYear: 2016, name: "", durationYears: 2, status: "ACTIVE", gradingSchemeId: "", notes: "" })).status).toBe(409);
  });
  it("does not delete a generation that has students", async () => {
    const s = await school(a, 2017, "DEL");
    await a.post("/students", person(s.generationId));
    expect((await a.call("DELETE", `/generations/${s.generationId}`)).status).toBe(409);
  });
});

it("renames a generation when its graduation year moves, unless it was named by hand", async () => {
  const s = await school(a, 1995, "REN"), edit = (over: Record<string, unknown>) => a.put(`/generations/${s.generationId}`, { intakeYear: 1995, name: "Generation 1997", durationYears: 2, status: "ACTIVE", gradingSchemeId: "", notes: "", ...over });
  const now = async () => { const g = await a.get(`/generations/${s.generationId}`); return [g.name, g.graduationYear]; };
  await edit({ durationYears: 3 });
  expect(await now()).toEqual(["Generation 1998", 1998]);
  await edit({ name: "Pioneers" });
  expect(await now()).toEqual(["Pioneers", 1997]);
});

describe("history", () => {
  it("keeps every class when a student moves and progresses", async () => {
    const s = await school(a, 2018, "MOV");
    const c1 = await s.room(s.y1.id, "A"), c2 = await s.room(s.y1.id, "B"), c3 = await s.room(s.y2.id, "A");
    const { id } = await a.post("/students", person(s.generationId, { programId: s.programId, classId: c1, admissionDate: "2018-01-10" }));
    await a.post(`/students/${id}/enroll`, { classId: c2, startDate: "2018-06-01", note: "Moved" });
    await a.post(`/students/${id}/enroll`, { classId: c3, startDate: "2019-01-05", note: "" });
    const list = (await a.get(`/students/${id}`)).enrollments.map((e: Any) => [e.class.id, e.status]);
    expect(list).toEqual([[c3, "ACTIVE"], [c2, "COMPLETED"], [c1, "TRANSFERRED"]]);
    expect((await a.call("POST", `/students/${id}/enroll`, { classId: c3, startDate: today })).status).toBe(409);
  });
  it("records status changes and closes the class on graduation", async () => {
    const s = await school(a, 2019, "STA"), c = await s.room(s.y1.id, "A");
    const { id } = await a.post("/students", person(s.generationId, { programId: s.programId, classId: c, admissionDate: "2019-01-10" }));
    expect((await a.call("POST", `/students/${id}/status`, { status: "GRADUATED", effectiveDate: "2999-01-01", reason: "" })).status).toBe(400);
    await a.post(`/students/${id}/status`, { status: "SUSPENDED", effectiveDate: "2019-05-01", reason: "Illness" });
    await a.post(`/students/${id}/status`, { status: "ACTIVE", effectiveDate: "2019-07-01", reason: "" });
    await a.post(`/students/${id}/status`, { status: "GRADUATED", effectiveDate: "2020-12-20", reason: "" });
    const d = await a.get(`/students/${id}`);
    expect(d.statusHistory.map((h: Any) => h.newStatus)).toEqual(["GRADUATED", "ACTIVE", "SUSPENDED", "ACTIVE"]);
    expect(d.enrollments[0].status).toBe("COMPLETED");
  });
  it("changes program by transfer, not by overwriting", async () => {
    const s = await school(a, 2020, "PRG"), c = await s.room(s.y1.id, "A"), { id: other } = await a.post("/programs", { code: "PR2", name: "Second" });
    const classOther = (await a.post("/classes", { generationYearId: s.y1.id, programId: other, name: "Z", room: "", capacity: "" })).id;
    const input = person(s.generationId, { programId: s.programId, classId: c }), { id } = await a.post("/students", input);
    expect((await a.call("PUT", `/students/${id}`, { ...input, programId: other })).status).toBe(409);
    await a.post(`/students/${id}/enroll`, { classId: classOther, startDate: today });
    expect((await a.get(`/students/${id}`)).program.code).toBe("PR2");
  });
  it("never overfills a class when several staff assign at once", async () => {
    const s = await school(a, 2021, "CAP"), c = await s.room(s.y1.id, "A", 3);
    const ids = []; for (let i = 0; i < 6; i++) ids.push((await a.post("/students", person(s.generationId, { programId: s.programId }))).id);
    const codes = (await Promise.all(ids.map((id) => a.call("POST", `/students/${id}/enroll`, { classId: c, startDate: today })))).map((r) => r.status).sort();
    expect(codes).toEqual([200, 200, 200, 409, 409, 409]);
  });
  it("undoes a whole bulk change when one student is invalid", async () => {
    const s = await school(a, 2022, "BLK");
    const one = await a.post("/students", person(s.generationId)), two = await a.post("/students", person(s.generationId, { status: "GRADUATED" }));
    expect((await a.call("POST", "/students/bulk", { action: "status", ids: [one.id, two.id], status: "GRADUATED", effectiveDate: today, reason: "" })).status).toBe(409);
    expect((await a.get(`/students/${one.id}`)).status).toBe("ACTIVE");
  });
  it("archives and restores instead of deleting", async () => {
    const s = await school(a, 2023, "ARC"), { id } = await a.post("/students", person(s.generationId)), q = `generationId=${s.generationId}`;
    await a.post(`/students/${id}/archive`);
    expect([(await a.get(`/students?${q}`)).total, (await a.get(`/students?${q}&archived=true`)).total]).toEqual([0, 1]);
    await a.del(`/students/${id}/archive`);
    expect((await a.get(`/students?${q}`)).total).toBe(1);
  });
});

it("lets the school year follow the ministry's dates", async () => {
  const s = await school(a, 2035, "MIN"), list = async () => (await a.get("/academic-years")) as Any[], year = async (y: number) => (await list()).find((x) => x.year === y);
  const y1 = await year(2035), dates = { year: 2035, name: y1.name, startDate: "2035-11-05", endDate: "2036-08-20" };
  await a.post("/terms", { academicYearId: y1.id, name: "Term 1", sequence: 1, startDate: "2035-01-01", endDate: "2035-06-30" });
  const clash = await a.call("PUT", `/academic-years/${y1.id}`, { ...dates, applyTo: "one" });
  expect(clash.status).toBe(409);
  expect(clash.data.error).toContain("overlap");
  const before = await year(2019);
  expect(await a.put(`/academic-years/${y1.id}`, { ...dates, applyTo: "later" })).toMatchObject({ movedTerms: 1 });
  expect(await year(2035)).toMatchObject({ name: "2035–2036", startDate: expect.stringMatching(/^2035-11-05/), terms: [{ startDate: expect.stringMatching(/^2035-11-05/) }] });
  expect(await year(2036)).toMatchObject({ name: "2036–2037", startDate: expect.stringMatching(/^2036-11-05/), endDate: expect.stringMatching(/^2037-08-20/) });
  expect(await year(2019)).toEqual(before);
  // One year can then differ on its own, and a new generation continues from the latest dates.
  const y2 = await year(2036);
  await a.put(`/academic-years/${y2.id}`, { year: 2036, name: y2.name, startDate: "2037-01-11", endDate: "2037-10-30", applyTo: "one" });
  expect((await year(2036)).name).toBe("2037");
  const next = await school(a, 2037, "MI2");
  expect((await a.get(`/generations/${next.generationId}`)).name).toBe("Generation 2039");
  expect((await year(2037)).startDate).toMatch(/^2038-01-11/);
  expect((await a.call("POST", "/terms", { academicYearId: y2.id, name: "Late", sequence: 9, startDate: "2039-01-01", endDate: "" })).status).toBe(400);
  expect(s.generationId).toBeTruthy();
});

it("protects history and integrity inside the database", async () => {
  const pg = new Pg({ connectionString: DATABASE_URL });
  await pg.connect();
  await expect(pg.query("UPDATE audit_logs SET action = 'x'")).rejects.toThrow();
  await expect(pg.query("DELETE FROM student_status_history")).rejects.toThrow();
  await expect(pg.query("INSERT INTO class_enrollments (id, student_id, class_id, status, start_date) SELECT gen_random_uuid(), student_id, class_id, 'ACTIVE', start_date FROM class_enrollments WHERE status = 'ACTIVE' LIMIT 1")).rejects.toThrow(/unique|null/i);
  await pg.end();
});

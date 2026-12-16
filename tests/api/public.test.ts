import { beforeAll, describe, expect, it } from "vitest";
import { BASE } from "../config";
import { admin, client, person, school, userWithRole, type Any, type Client } from "./client";

const visitor = client();
const ask = (q: string, as = "") => visitor.get(`/public/ask?${new URLSearchParams({ q, as })}`);
let a: Client, s: Awaited<ReturnType<typeof school>>, people: Any[] = [];

beforeAll(async () => {
  a = await admin();
  // Started 2031, so this is Generation 2033.
  s = await school(a, 2031, "PUB");
  const roomA = await s.room(s.y1.id, "A"), roomB = await s.room(s.y1.id, "B");
  const add = async (gender: string, provinceCode: string, classId?: string) => {
    const p = await a.post("/students", person(s.generationId, { gender, programId: s.programId, phone: "012999888", permanent: { provinceCode }, ...(classId && { classId, admissionDate: "2031-01-10" }) }));
    people.push(p);
  };
  for (let i = 0; i < 6; i++) await add("FEMALE", "02", roomA);
  for (let i = 0; i < 5; i++) await add("MALE", "02", roomB);
  await add("MALE", "08");
});

describe("visitors without an account", () => {
  it("get male and female students in each class of a generation", async () => {
    const r = await ask("I want to know 2033 how many male or female students each class");
    expect(r).toMatchObject({ understood: true, scope: ["Generation 2033"], whole: { total: 12, male: 6, female: 6 } });
    expect(r.rows).toEqual([
      { label: "Year 1 · PUB A", total: 6, male: 0, female: 6, few: false }, { label: "Year 1 · PUB B", total: 5, male: 5, female: 0, few: false },
      { label: "No class recorded", total: 1, male: 1, female: 0, few: false },
    ]);
  });
  it("can choose the school year instead of the generation", async () => {
    expect((await ask("2032 each class")).scope[0]).toBe("School year 2032"); // only a school year has this number
    expect((await ask("2033 each class")).other ?? null).toBeNull();
  });
  it("never see very small groups by home province", async () => {
    const r = await ask("generation 2033 by province");
    expect(r.whole.total).toBe(12);
    expect(r.rows.every((x: Any) => x.total === null && x.male === null)).toBe(true);
    expect((await ask("generation 2033 from Kandal")).whole).toEqual({ total: null, male: null, female: null, few: true });
    const map = await visitor.get(`/public/map?generationId=${s.generationId}`);
    expect(map.provinces.find((p: Any) => p.code === "08").total).toBeNull();
  });
  it("never receive personal details", async () => {
    const text = JSON.stringify([await ask("2033 each class"), await ask("Given Test 012999888 2033"), await visitor.get("/public/map")]) + (await (await fetch(`${BASE}/explore`)).text()) + (await (await fetch(`${BASE}/search`)).text());
    for (const p of people) for (const secret of [p.id, p.studentCode].filter(Boolean)) expect(text).not.toContain(secret);
    expect(text).not.toMatch(/firstName|studentCode|dateOfBirth/);
  });
  it("still cannot open anything else", async () => {
    for (const path of ["/students", "/analytics/map", "/analytics/overview", "/settings"]) expect((await visitor.call("GET", path)).status, path).toBe(401);
  });
  it("are told when a question is not understood", async () => expect(await ask("what is the weather")).toEqual({ understood: false, reason: "unrelated", unknown: ["weather"] }));
  it("refuse a malformed filter", async () => expect((await visitor.call("GET", "/public/map?generationId=x")).status).toBe(400));
});

it("lets an administrator switch the public page off", async () => {
  const { name, nameKm, address, phone, email, establishedYear } = await a.get("/settings");
  const save = (publicPage: boolean) => a.put("/settings", { name, nameKm: nameKm ?? "", address: address ?? "", phone: phone ?? "", email: email ?? "", establishedYear, publicPage });
  const landing = async (path: string) => new URL((await fetch(BASE + path, { redirect: "manual" })).headers.get("location") ?? path, BASE).pathname;
  expect(await landing("/")).toBe("/explore");
  await save(false);
  try {
    expect((await visitor.call("GET", "/public/map")).status).toBe(404);
    expect((await visitor.call("GET", "/public/ask?q=2033")).status).toBe(404);
    expect([await landing("/"), await landing("/explore"), await landing("/search")]).toEqual(["/login", "/login", "/login"]);
    expect((await a.call("GET", "/public/map")).status).toBe(200);
    const staff = await userWithRole(a, "Read-only Staff", "switch@test.local");
    expect((await staff.call("PUT", "/settings", { publicPage: true })).status).toBe(403);
  } finally { await save(true); }
  expect((await visitor.call("GET", "/public/map")).status).toBe(200);
});

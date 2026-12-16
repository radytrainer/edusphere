import { beforeAll, describe, expect, it } from "vitest";
import { ADMIN, BASE } from "../config";
import { admin, client, person, school, signIn, userWithRole, type Any, type Client } from "./client";

let a: Client, s: Awaited<ReturnType<typeof school>>, student: Any;
beforeAll(async () => {
  a = await admin();
  s = await school(a, 2011, "ACC");
  student = await a.post("/students", person(s.generationId, { programId: s.programId, family: { fatherName: "Private Father" } }));
});

describe("authentication", () => {
  it("rejects requests without a session", async () => {
    for (const path of ["/students", "/analytics/overview", "/reports/enrollment", "/settings", `/students/${student.id}`, "/students/export?format=csv"]) expect((await client().call("GET", path)).status, path).toBe(401);
  });
  it("gives one message for a wrong password and an unknown account", async () => {
    const wrong = await client().call("POST", "/auth/login", { email: ADMIN.email, password: "wrong" }), unknown = await client().call("POST", "/auth/login", { email: "nobody@test.local", password: "wrong" });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.data).toEqual(unknown.data);
  });
  it("sets an httpOnly cookie and ends the session on sign-out", async () => {
    const u = await userWithRole(a, "Read-only Staff", "logout@test.local");
    const login = await client().call("POST", "/auth/login", { email: u.email, password: u.password });
    expect(login.res.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(login.res.headers.get("set-cookie")).toMatch(/SameSite=lax/i);
    await u.post("/auth/logout");
    expect((await u.call("GET", "/students")).status).toBe(401);
  });
  it("blocks everything until a temporary password is changed", async () => {
    const role = (await a.get("/roles")).find((r: Any) => r.name === "Management").id;
    await a.post("/users", { name: "New", email: "new@test.local", roleId: role, password: "Temporary-password-1" });
    const c = await signIn("new@test.local", "Temporary-password-1");
    expect((await c.call("GET", "/students")).status).toBe(403);
  });
  it("limits repeated sign-in attempts", async () => {
    const codes = [];
    for (let i = 0; i < 10; i++) codes.push((await client().call("POST", "/auth/login", { email: "limited@test.local", password: "x" })).status);
    expect(codes.slice(0, 8)).toEqual(Array(8).fill(401));
    expect(codes.at(-1)).toBe(429);
  });
  it("signs a deactivated user out at once and keeps the last administrator", async () => {
    const u = await userWithRole(a, "Read-only Staff", "leaver@test.local"), roles = await a.get("/roles");
    await a.put(`/users/${u.id}`, { name: "Leaver", roleId: roles.find((r: Any) => r.name === "Read-only Staff").id, isActive: false, password: "" });
    expect((await u.call("GET", "/students")).status).toBe(401);
    const me = (await a.get("/users")).find((x: Any) => x.email === ADMIN.email);
    expect((await a.call("PUT", `/users/${me.id}`, { name: "Admin", roleId: me.role.id, isActive: false, password: "" })).status).toBeGreaterThanOrEqual(400);
  });
});

it("blocks cross-site writes", async () => {
  for (const origin of ["https://evil.example", "null"]) expect((await a.call("POST", "/programs", { code: "X", name: "X" }, { origin })).status).toBe(403);
});

it("sends security headers and no database details", async () => {
  const res = await fetch(`${BASE}/login`), html = await res.text();
  expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  expect(html).not.toMatch(/postgres(ql)?:/);
  const bad = await a.call("GET", "/students/not-an-id");
  expect(bad.status).toBe(404);
  expect(JSON.stringify(bad.data)).not.toMatch(/prisma|select/i);
});

describe("roles", () => {
  it("keeps read-only staff away from sensitive data and changes", async () => {
    const v = await userWithRole(a, "Read-only Staff", "viewer@test.local");
    const detail = await v.get(`/students/${student.id}`);
    expect(JSON.stringify(detail)).not.toContain("Private Father");
    for (const [m, p, b] of [["POST", "/students", person(s.generationId)], ["DELETE", `/generations/${s.generationId}`], ["GET", "/audit"], ["GET", "/users"], ["GET", "/employment"], ["GET", "/students/export?format=csv"], ["GET", "/reports/enrollment?format=csv"], ["GET", "/reports/employment"], ["POST", "/imports"], ["GET", `/students/${student.id}/transcript`], ["POST", `/students/${student.id}/status`, {}], ["POST", `/students/${student.id}/archive`]] as [string, string, unknown?][])
      expect((await v.call(m, p, b)).status, `${m} ${p}`).toBe(403);
    expect((await v.call("POST", "/students/bulk", { action: "archive", ids: [student.id] })).status).toBe(403);
  });
  it("shows management family and salary data, but no editing", async () => {
    const m = await userWithRole(a, "Management", "manager@test.local");
    expect(JSON.stringify(await m.get(`/students/${student.id}`))).toContain("Private Father");
    expect((await m.call("POST", "/students", person(s.generationId))).status).toBe(403);
  });
  it("limits academic staff to students of their own classes", async () => {
    const t = await userWithRole(a, "Academic Staff", "teacher@test.local");
    const mine = await s.room(s.y1.id, "MINE"), other = await s.room(s.y1.id, "OTHER");
    const inside = await a.post("/students", person(s.generationId, { programId: s.programId, classId: mine })), outside = await a.post("/students", person(s.generationId, { programId: s.programId, classId: other }));
    expect((await t.get("/students")).total).toBe(0);
    await a.put(`/classes/${mine}/staff`, { userIds: [t.id] });
    const list = await t.get("/students");
    expect(list.items.map((x: Any) => x.id)).toEqual([inside.id]);
    expect((await t.call("GET", `/students/${outside.id}`)).status).toBe(404);
    expect((await t.call("GET", `/students/${outside.id}/transcript`)).status).toBe(404);
    expect((await t.call("GET", `/classes/${other}`)).status).toBeGreaterThanOrEqual(403);
    expect((await t.get("/analytics/overview")).totals.total).toBe(1);
    expect((await t.get("/reports/enrollment")).summary[0].value).toBe(1);
    expect((await t.get("/search?q=Test")).students?.length ?? 1).toBe(1);
  });
  it("stops an administrator from removing the top role's permissions", async () => {
    const top = (await a.get("/roles")).find((r: Any) => r.name === "Super Administrator");
    expect((await a.call("PUT", `/roles/${top.id}`, { name: top.name, description: "", permissions: [] })).status).toBeGreaterThanOrEqual(400);
  });
});

it("records who did what, without family details", async () => {
  await a.put(`/students/${student.id}`, person(s.generationId, { programId: s.programId, firstNameEn: "Renamed", family: { fatherName: "Another Father" } }));
  const log = JSON.stringify(await a.get("/audit?recordType=student"));
  expect(log).toContain("Renamed");
  expect(log).not.toMatch(/(Private|Another) Father/);
});

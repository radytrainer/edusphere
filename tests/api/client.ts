import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import { ADMIN, BASE } from "../config";

// Response shapes are asserted by the tests themselves.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;
export type Reply = { status: number; data: Any; res: Response };
export type Client = ReturnType<typeof client>;

export function client(cookie = "") {
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> => {
    const form = body instanceof FormData;
    const res = await fetch(`${BASE}/api${path}`, {
      method, headers: { origin: BASE, ...(cookie && { cookie }), ...(body && !form ? { "content-type": "application/json" } : {}), ...headers },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
    const json = res.headers.get("content-type")?.includes("json");
    return { status: res.status, data: json ? await res.json() : Buffer.from(await res.arrayBuffer()), res };
  };
  /** Fails the test with the server's message unless the call succeeds. */
  const ok = async (method: string, path: string, body?: unknown) => {
    const r = await call(method, path, body);
    expect(r.status, `${method} ${path}: ${JSON.stringify(r.data).slice(0, 400)}`).toBe(200);
    return r.data;
  };
  return { cookie, call, ok, get: (p: string) => ok("GET", p), post: (p: string, b?: unknown) => ok("POST", p, b ?? {}), put: (p: string, b: unknown) => ok("PUT", p, b), del: (p: string) => ok("DELETE", p) };
}

export async function signIn(email: string, password: string) {
  const r = await client().call("POST", "/auth/login", { email, password });
  expect(r.status, JSON.stringify(r.data)).toBe(200);
  return client(r.res.headers.get("set-cookie")!.split(";")[0]);
}

let adminPassword = ADMIN.password;
/** The first administrator must change the installation password before doing anything. */
export async function admin() {
  const changed = "Changed-admin-password-2";
  for (const password of [changed, adminPassword]) {
    const r = await client().call("POST", "/auth/login", { email: ADMIN.email, password });
    if (r.status !== 200) continue;
    const c = client(r.res.headers.get("set-cookie")!.split(";")[0]);
    if (r.data.mustChangePassword) { await c.post("/auth/password", { currentPassword: password, newPassword: changed }); adminPassword = changed; return signIn(ADMIN.email, changed); }
    return c;
  }
  throw new Error("Cannot sign in as administrator");
}

export async function userWithRole(a: Client, role: string, email: string) {
  const roles: Any[] = await a.get("/roles"), temporary = "Temporary-password-1", password = "Personal-password-1";
  await a.post("/users", { name: `Test ${role}`, email, roleId: roles.find((r) => r.name === role).id, password: temporary });
  const first = await signIn(email, temporary);
  await first.post("/auth/password", { currentPassword: temporary, newPassword: password });
  const c = await signIn(email, password);
  return Object.assign(c, { id: ((await a.get("/users")) as Any[]).find((u) => u.email === email).id as string, email, password });
}

/** A generation with one program class per study year, and a course with two assessments. */
export async function school(a: Client, intakeYear: number, code: string) {
  const { id: generationId } = await a.post("/generations", { intakeYear, name: "", durationYears: 2, status: "ACTIVE", gradingSchemeId: "", notes: "" });
  const { id: programId } = await a.post("/programs", { code, name: `Program ${code}` });
  const generation = await a.get(`/generations/${generationId}`);
  const [y1, y2] = [...generation.years].sort((p: Any, q: Any) => p.yearLevel - q.yearLevel);
  const room = async (generationYearId: string, name: string, capacity: number | null = null) => (await a.post("/classes", { generationYearId, programId, name, capacity, room: "" })).id as string;
  return { generationId, programId, y1, y2, room };
}

let n = 0;
export const person = (generationId: string, over: Record<string, unknown> = {}) => ({
  firstNameEn: `Given ${++n} ${randomUUID().slice(0, 8)}`, lastNameEn: "Test", gender: n % 2 ? "FEMALE" : "MALE", dateOfBirth: "2005-06-15", generationId, status: "ACTIVE", ...over,
});

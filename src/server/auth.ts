import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import type { PermissionKey } from "@/lib/permissions";
import { db } from "./db";
import { forbidden } from "./errors";

const SESSION_COOKIE = "edusphere_session";
const SESSION_HOURS = 12;
const KEY_LENGTH = 64;
const COST = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scrypt(password, salt, KEY_LENGTH, COST, (e, key) => (e ? reject(e) : resolve(key))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await derive(password, salt)).toString("base64")}`;
}

// Compared against when the account does not exist, so response time does not reveal which emails are registered.
const DUMMY_HASH = `scrypt$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(KEY_LENGTH).toString("base64")}`;

export async function verifyPassword(password: string, stored: string | undefined) {
  const [, salt, hash] = (stored ?? DUMMY_HASH).split("$");
  const ok = timingSafeEqual(await derive(password, Buffer.from(salt, "base64")), Buffer.from(hash, "base64"));
  return ok && stored !== undefined;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  mustChangePassword: boolean;
  permissions: PermissionKey[];
};

export async function createSession(userId: string, meta: { ip?: string; userAgent?: string }) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600_000);
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt, ipAddress: meta.ip, userAgent: meta.userAgent?.slice(0, 300) } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: (process.env.APP_URL ?? "").startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });
}

export async function currentTokenHash() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : undefined;
}

export async function destroySession() {
  const tokenHash = await currentTokenHash();
  if (tokenHash) await db.session.deleteMany({ where: { tokenHash } });
  (await cookies()).delete(SESSION_COOKIE);
}

async function userFromToken(token: string | undefined): Promise<CurrentUser | null> {
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { role: { include: { permissions: true } } } } },
  });
  if (!session || session.expiresAt < new Date() || !session.user.isActive) return null;
  const { user } = session;
  return {
    id: user.id, name: user.name, email: user.email, role: user.role.name, mustChangePassword: user.mustChangePassword,
    permissions: user.role.permissions.map((p) => p.permissionKey as PermissionKey),
  };
}

export const getCurrentUser = cache(async () => userFromToken((await cookies()).get(SESSION_COOKIE)?.value));

export const can = (user: CurrentUser, ...keys: PermissionKey[]) => keys.some((k) => user.permissions.includes(k));
export function assertCan(user: CurrentUser, ...keys: PermissionKey[]) {
  if (!can(user, ...keys)) throw forbidden();
}

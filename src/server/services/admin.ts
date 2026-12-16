import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { ALL_PERMISSIONS, type PermissionKey } from "@/lib/permissions";
import type { changePasswordSchema, roleSchema, schoolSchema, userCreateSchema, userUpdateSchema } from "@/lib/schemas";
import { audit, diff } from "../audit";
import { currentTokenHash, hashPassword, verifyPassword, type CurrentUser } from "../auth";
import { db, type Tx } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { rateLimit } from "../rate-limit";

const userSelect = {
  id: true, name: true, email: true, isActive: true, mustChangePassword: true, lastLoginAt: true, createdAt: true, role: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

export const listUsers = () => db.user.findMany({ select: userSelect, orderBy: [{ isActive: "desc" }, { name: "asc" }] });
export type UserRow = Awaited<ReturnType<typeof listUsers>>[number];

/** Nobody can hand out more access than they hold. */
async function assertGrantable(tx: Tx, roleId: string, user: CurrentUser) {
  const role = await tx.role.findUnique({ where: { id: roleId }, include: { permissions: true } });
  if (!role) throw badRequest("Select a role", { roleId: "Role not found" });
  if (role.permissions.some((p) => !user.permissions.includes(p.permissionKey as PermissionKey))) throw forbidden("This role has permissions that you do not have");
}
/** Guards against locking everyone out. Serialized, so two admins cannot remove each other at once. */
async function assertAdminRemains(tx: Tx) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(710001)`;
  const admins = await tx.user.count({ where: { isActive: true, role: { permissions: { some: { permissionKey: "users.manage" } } } } });
  if (!admins) throw conflict("At least one active user must be able to manage users");
}

export async function createUser(input: z.output<typeof userCreateSchema>, user: CurrentUser) {
  const { password, ...data } = input;
  const passwordHash = await hashPassword(password);
  return db.$transaction(async (tx) => {
    await assertGrantable(tx, data.roleId, user);
    if (await tx.user.findUnique({ where: { email: data.email } })) throw conflict("This email is already in use", { email: "Already in use" });
    const row = await tx.user.create({ data: { ...data, passwordHash, mustChangePassword: true }, select: userSelect });
    await audit(tx, user, "create", "user", row.id, { name: row.name, email: row.email, role: row.role.name });
    return row;
  });
}
export async function updateUser(id: string, input: z.output<typeof userUpdateSchema>, user: CurrentUser) {
  const { password, ...data } = input;
  const passwordHash = password ? await hashPassword(password) : undefined;
  await db.$transaction(async (tx) => {
    const before = await tx.user.findUnique({ where: { id } });
    if (!before) throw notFound("User");
    if (id === user.id && !data.isActive) throw conflict("You cannot deactivate your own account");
    await assertGrantable(tx, before.roleId, user);
    await assertGrantable(tx, data.roleId, user);
    await tx.user.update({ where: { id }, data: { ...data, ...(passwordHash ? { passwordHash, mustChangePassword: id !== user.id } : {}) } });
    if (passwordHash || !data.isActive) await tx.session.deleteMany({ where: { userId: id } });
    await assertAdminRemains(tx);
    await audit(tx, user, "update", "user", id, { ...diff(before, data), ...(passwordHash ? { password: "reset" } : {}) });
  });
}
export async function changePassword(input: z.output<typeof changePasswordSchema>, user: CurrentUser) {
  await rateLimit(`password:${user.id}`, 10, 900);
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(input.currentPassword, row.passwordHash))) throw badRequest("The current password is incorrect", { currentPassword: "Incorrect password" });
  if (input.currentPassword === input.newPassword) throw badRequest("Choose a different password", { newPassword: "Must differ from the current password" });
  const passwordHash = await hashPassword(input.newPassword), keep = await currentTokenHash();
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } });
    await tx.session.deleteMany({ where: { userId: user.id, tokenHash: { not: keep } } });
    await audit(tx, user, "password_change", "user", user.id);
  });
}

export async function listRoles() {
  const roles = await db.role.findMany({ include: { permissions: true, _count: { select: { users: true } } }, orderBy: { name: "asc" } });
  return roles.map((r) => ({ ...r, permissions: r.permissions.map((p) => p.permissionKey) }));
}
export type RoleRow = Awaited<ReturnType<typeof listRoles>>[number];

export async function saveRole(id: string | null, input: z.output<typeof roleSchema>, user: CurrentUser) {
  const unknown = input.permissions.filter((p) => !ALL_PERMISSIONS.includes(p as PermissionKey));
  if (unknown.length) throw badRequest("Unknown permission");
  if (input.permissions.some((p) => !user.permissions.includes(p as PermissionKey))) throw forbidden("You cannot grant a permission that you do not have");
  return db.$transaction(async (tx) => {
    const before = id ? await tx.role.findUnique({ where: { id }, include: { permissions: true } }) : null;
    if (id && !before) throw notFound("Role");
    if (before?.name === "Super Administrator") throw conflict("The Super Administrator role cannot be changed");
    const data = { name: input.name, description: input.description };
    const row = before ? await tx.role.update({ where: { id: before.id }, data }) : await tx.role.create({ data });
    await tx.rolePermission.deleteMany({ where: { roleId: row.id } });
    await tx.rolePermission.createMany({ data: [...new Set(input.permissions)].map((permissionKey) => ({ roleId: row.id, permissionKey })) });
    await assertAdminRemains(tx);
    await audit(tx, user, before ? "update" : "create", "role", row.id, diff({ ...before, permissions: before?.permissions.map((p) => p.permissionKey).sort() ?? [] }, { ...data, permissions: [...input.permissions].sort() }));
    return { id: row.id };
  });
}
export async function deleteRole(id: string, user: CurrentUser) {
  const role = await db.role.findUnique({ where: { id }, include: { _count: { select: { users: true } } } });
  if (!role) throw notFound("Role");
  if (role.isSystem) throw conflict("Built-in roles cannot be deleted");
  if (role._count.users) throw conflict("Move this role's users to another role first");
  await db.role.delete({ where: { id } });
  await audit(null, user, "delete", "role", id, { name: role.name });
}

export async function getSchool() {
  const row = await db.schoolSetting.findUnique({ where: { id: 1 } });
  return row ?? (await db.schoolSetting.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }));
}
export async function saveSchool(input: z.output<typeof schoolSchema>, user: CurrentUser) {
  const before = await getSchool();
  await db.schoolSetting.update({ where: { id: 1 }, data: input });
  await audit(null, user, "update", "settings", "1", diff(before, input));
}

export async function listAudit(f: { recordType?: string; action?: string; userId?: string; from?: Date; to?: Date }, page: { skip: number; take: number }) {
  const where: Prisma.AuditLogWhereInput = { recordType: f.recordType, action: f.action, userId: f.userId, createdAt: { gte: f.from, lt: f.to } };
  const [total, rows, types] = await Promise.all([
    db.auditLog.count({ where }), db.auditLog.findMany({ where, orderBy: { id: "desc" }, ...page }),
    db.auditLog.findMany({ distinct: ["recordType"], select: { recordType: true }, orderBy: { recordType: "asc" } }),
  ]);
  return { total, items: rows.map((r) => ({ ...r, id: String(r.id) })), recordTypes: types.map((t) => t.recordType) };
}
export type AuditRow = Awaited<ReturnType<typeof listAudit>>["items"][number];

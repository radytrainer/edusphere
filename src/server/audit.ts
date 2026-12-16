import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "./auth";
import { db, type Tx } from "./db";

export type Actor = Pick<CurrentUser, "id" | "name">;

/** Audit readers may lack access to these fields, so only the fact that they changed is kept. */
const SENSITIVE = new Set(["salary", "family", "password", "passwordHash"]);

const plain = (v: unknown): unknown => {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (v && typeof v === "object" && "toFixed" in v) return Number(v);
  return v === undefined ? null : v;
};

export function diff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const out: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(after)) {
    if (after[key] === undefined) continue;
    const from = plain(before[key]), to = plain(after[key]);
    if (JSON.stringify(from) === JSON.stringify(to)) continue;
    out[key] = SENSITIVE.has(key) ? { from: "[restricted]", to: "[restricted]" } : { from, to };
  }
  return out;
}

export async function audit(tx: Tx | null, actor: Actor | null, action: string, recordType: string, recordId?: string | null, changes?: unknown) {
  await (tx ?? db).auditLog.create({
    data: {
      userId: actor?.id, userName: actor?.name, action, recordType, recordId,
      changes: changes === undefined ? undefined : (JSON.parse(JSON.stringify(changes)) as Prisma.InputJsonValue),
    },
  });
}

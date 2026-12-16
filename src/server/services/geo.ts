import type { z } from "zod";
import type { locationHistorySchema } from "@/lib/schemas";
import { audit } from "../audit";
import type { CurrentUser } from "../auth";
import { toDate } from "../dates";
import { db } from "../db";
import { badRequest, notFound } from "../errors";

const select = { code: true, nameEn: true, nameKm: true, type: true } as const;
const LEVELS = [
  { level: "PROVINCE", digits: 2 }, { level: "DISTRICT", digits: 4 }, { level: "COMMUNE", digits: 6 }, { level: "VILLAGE", digits: 8 },
] as const;
type Unit = { code: string; nameEn: string; nameKm: string; type: string };

/** Children of `parent`, or all provinces without one. Codes are fixed-width, so order by code is the official order. */
export async function listLocations(parent: string | null): Promise<Unit[]> {
  const orderBy = { code: "asc" } as const;
  switch (parent?.length ?? 0) {
    case 0: return db.province.findMany({ where: { isActive: true }, select, orderBy });
    case 2: return db.district.findMany({ where: { provinceCode: parent!, isActive: true }, select, orderBy });
    case 4: return db.commune.findMany({ where: { districtCode: parent!, isActive: true }, select, orderBy });
    case 6: return db.village.findMany({ where: { communeCode: parent!, isActive: true }, select, orderBy });
    default: throw badRequest("Invalid location code");
  }
}

/** Khmer or English search over every level, former names included. */
export async function searchLocations(q: string) {
  const contains = { contains: q, mode: "insensitive" as const };
  const args = { where: { OR: [{ nameEn: contains }, { nameKm: contains }, { code: q }] }, select, orderBy: { code: "asc" as const }, take: 25 };
  const [provinces, districts, communes, villages, former] = await Promise.all([
    db.province.findMany(args), db.district.findMany(args), db.commune.findMany(args), db.village.findMany(args),
    db.locationHistory.findMany({ where: { OR: [{ nameEn: contains }, { nameKm: contains }, { formerCode: q }] }, take: 25 }),
  ]);
  const results = [provinces, districts, communes, villages].flatMap((rows, i) => rows.map((r) => ({ ...r, level: LEVELS[i].level as string, former: null as string | null })));
  for (const h of former) {
    const unit = await findUnit(h.code);
    if (unit) results.push({ ...unit, level: h.level, former: [h.nameEn, h.nameKm].filter(Boolean).join(" / ") });
  }
  const parents = await namesFor(results.flatMap((r) => [2, 4, 6].filter((n) => n < r.code.length).map((n) => r.code.slice(0, n))));
  return results.map((r) => ({ ...r, path: [2, 4, 6].filter((n) => n < r.code.length).reverse().map((n) => parents.get(r.code.slice(0, n))).join(", ") }));
}
async function findUnit(code: string): Promise<Unit | null> {
  const args = { where: { code }, select };
  if (code.length === 2) return db.province.findUnique(args);
  if (code.length === 4) return db.district.findUnique(args);
  if (code.length === 6) return db.commune.findUnique(args);
  return db.village.findUnique(args);
}
async function namesFor(codes: string[]) {
  const where = { code: { in: [...new Set(codes)] } };
  const rows = (await Promise.all([db.province.findMany({ where, select }), db.district.findMany({ where, select }), db.commune.findMany({ where, select })])).flat();
  return new Map(rows.map((r) => [r.code, r.nameEn]));
}

export const listHistory = () => db.locationHistory.findMany({ orderBy: [{ code: "asc" }, { validTo: "desc" }], take: 500 });
export async function addHistory(input: z.output<typeof locationHistorySchema>, user: CurrentUser) {
  const expected = LEVELS.find((l) => l.level === input.level)!;
  if (input.code.length !== expected.digits || !(await findUnit(input.code))) throw badRequest("No current location has this code", { code: `Enter an existing ${expected.digits}-digit code` });
  const row = await db.locationHistory.create({ data: { ...input, validFrom: toDate(input.validFrom), validTo: toDate(input.validTo) } });
  await audit(null, user, "create", "location_history", row.id, input);
  return row;
}
export async function removeHistory(id: string, user: CurrentUser) {
  const row = await db.locationHistory.findUnique({ where: { id } });
  if (!row) throw notFound("Former name");
  await db.locationHistory.delete({ where: { id } });
  await audit(null, user, "delete", "location_history", id, { code: row.code, nameEn: row.nameEn });
}

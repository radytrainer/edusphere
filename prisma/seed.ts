/** Reference data every installation needs. Safe to run again: it never overwrites edits made in the app. */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { DEFAULT_ROLES, PERMISSIONS } from "../src/lib/permissions";
import { passwordSchema } from "../src/lib/schemas";
import { hashPassword } from "../src/server/auth";
import { db } from "../src/server/db";

type Row = [code: string, km: string, en: string, type: string];

async function main() {
  for (const [key, description] of Object.entries(PERMISSIONS)) await db.permission.upsert({ where: { key }, create: { key, description }, update: { description } });
  for (const { permissions, ...role } of DEFAULT_ROLES) {
    const existing = await db.role.findUnique({ where: { name: role.name } });
    if (!existing) await db.role.create({ data: { ...role, isSystem: true, permissions: { create: permissions.map((permissionKey) => ({ permissionKey })) } } });
    // New permissions added by an upgrade always reach the top role.
    else if (role.name === "Super Administrator") await db.rolePermission.createMany({ data: permissions.map((permissionKey) => ({ roleId: existing.id, permissionKey })), skipDuplicates: true });
  }

  const geo = JSON.parse(readFileSync("data/gazetteer.json", "utf8")) as Record<"provinces" | "districts" | "communes" | "villages", Row[]>;
  const unit = ([code, nameKm, nameEn, type]: Row) => ({ code, nameKm, nameEn, type });
  await db.province.createMany({ data: geo.provinces.map(unit), skipDuplicates: true });
  await db.district.createMany({ data: geo.districts.map((r) => ({ ...unit(r), provinceCode: r[0].slice(0, 2) })), skipDuplicates: true });
  await db.commune.createMany({ data: geo.communes.map((r) => ({ ...unit(r), districtCode: r[0].slice(0, 4) })), skipDuplicates: true });
  for (let i = 0; i < geo.villages.length; i += 2000)
    await db.village.createMany({ data: geo.villages.slice(i, i + 2000).map((r) => ({ ...unit(r), communeCode: r[0].slice(0, 6) })), skipDuplicates: true });

  await db.schoolSetting.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  if (!(await db.gradingScheme.count()))
    await db.gradingScheme.create({
      data: {
        name: "Standard", passMark: 50, isDefault: true,
        rules: { create: [["A", 85, 4, "Excellent"], ["B", 75, 3, "Good"], ["C", 65, 2, "Fair"], ["D", 50, 1, "Pass"], ["F", 0, 0, "Fail"]].map(([letter, minPercent, gradePoint, description]) => ({ letter: String(letter), minPercent: Number(minPercent), gradePoint: Number(gradePoint), description: String(description) })) },
      },
    });

  if (!(await db.user.count())) {
    const email = process.env.ADMIN_EMAIL?.toLowerCase(), password = passwordSchema.safeParse(process.env.ADMIN_PASSWORD);
    if (!email || !password.success || password.data.startsWith("CHANGE_ME")) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) to create the first administrator");
    const role = await db.role.findUniqueOrThrow({ where: { name: "Super Administrator" } });
    await db.user.create({ data: { email, name: "Administrator", roleId: role.id, passwordHash: await hashPassword(password.data), mustChangePassword: process.env.NODE_ENV === "production" } });
    console.log(`Created administrator ${email}`);
  }
  console.log("Reference data is ready:", { provinces: await db.province.count(), districts: await db.district.count(), communes: await db.commune.count(), villages: await db.village.count() });
}
main().then(() => db.$disconnect()).catch((e) => { console.error(e); process.exit(1); });

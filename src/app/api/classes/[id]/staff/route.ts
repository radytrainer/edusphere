import { body, route } from "@/server/route";
import { classStaffSchema } from "@/lib/schemas";
import { db } from "@/server/db";
import { setClassStaff } from "@/server/services/academics";

/** People who can be assigned to a class. */
export const GET = route("programs.manage", () => db.user.findMany({ where: { isActive: true }, select: { id: true, name: true, role: { select: { name: true } } }, orderBy: { name: "asc" } }));
export const PUT = route("programs.manage", async ({ req, params, user }) => setClassStaff(params.id, [...new Set((await body(req, classStaffSchema)).userIds)], user));

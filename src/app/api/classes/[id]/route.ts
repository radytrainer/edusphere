import { body, route } from "@/server/route";
import { classUpdateSchema } from "@/lib/schemas";
import { getClass, removeClass, updateClass } from "@/server/services/academics";

export const GET = route(["students.view_all", "students.view_assigned"], ({ params, user }) => getClass(params.id, user));
export const PUT = route("programs.manage", async ({ req, params, user }) => updateClass(params.id, await body(req, classUpdateSchema), user));
export const DELETE = route("programs.manage", ({ params, user }) => removeClass(params.id, user));

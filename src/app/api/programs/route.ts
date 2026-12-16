import { body, route } from "@/server/route";
import { programSchema } from "@/lib/schemas";
import { createProgram, listPrograms } from "@/server/services/academics";

export const GET = route(["students.view_all", "students.view_assigned"], ({ user }) => listPrograms(user));
export const POST = route("programs.manage", async ({ req, user }) => createProgram(await body(req, programSchema), user));

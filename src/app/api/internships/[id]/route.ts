import { body, route } from "@/server/route";
import { internshipSchema } from "@/lib/schemas";
import { archiveCareer, saveInternship } from "@/server/services/careers";

export const PUT = route("careers.manage", async ({ req, params, user }) => saveInternship(params.id, await body(req, internshipSchema), user));
export const DELETE = route("careers.manage", ({ params, user }) => archiveCareer("internship", params.id, user));

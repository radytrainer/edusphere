import { body, route } from "@/server/route";
import { academicYearSchema } from "@/lib/schemas";
import { deleteReference, saveAcademicYear } from "@/server/services/academics";

export const PUT = route("academics.manage", async ({ req, params, user }) => saveAcademicYear(params.id, await body(req, academicYearSchema), user));
export const DELETE = route("academics.manage", ({ params, user }) => deleteReference("academicYear", params.id, user));

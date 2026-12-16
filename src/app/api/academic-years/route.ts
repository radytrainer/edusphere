import { body, route } from "@/server/route";
import { academicYearSchema } from "@/lib/schemas";
import { listAcademicYears, saveAcademicYear } from "@/server/services/academics";

export const GET = route(null, () => listAcademicYears());
export const POST = route("academics.manage", async ({ req, user }) => saveAcademicYear(null, await body(req, academicYearSchema), user));

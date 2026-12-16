import { body, route } from "@/server/route";
import { bulkSchema } from "@/lib/schemas";
import { bulkStudents } from "@/server/services/students";

export const POST = route(["students.edit", "enrollment.manage", "students.archive"], async ({ req, user }) => bulkStudents(await body(req, bulkSchema), user));

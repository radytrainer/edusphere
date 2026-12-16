import { body, route } from "@/server/route";
import { studentSchema } from "@/lib/schemas";
import { getStudent, updateStudent } from "@/server/services/students";

export const GET = route(["students.view_all", "students.view_assigned"], ({ params, user }) => getStudent(params.id, user));
export const PUT = route("students.edit", async ({ req, params, user }) => updateStudent(params.id, await body(req, studentSchema), user));

import { body, pageParams, route } from "@/server/route";
import { parseFilters } from "@/lib/filters";
import { studentSchema } from "@/lib/schemas";
import { createStudent, listStudents } from "@/server/services/students";

export const GET = route(["students.view_all", "students.view_assigned"], async ({ search, user }) => {
  const { info, range } = pageParams(search);
  return { ...(await listStudents(parseFilters(search), user, range, search.get("sort"))), ...info };
});
/** `?force=1` confirms registration despite a possible duplicate. */
export const POST = route("students.create", async ({ req, user, search }) => createStudent(await body(req, studentSchema), user, search.get("force") === "1"));

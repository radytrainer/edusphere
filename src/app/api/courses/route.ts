import { body, route } from "@/server/route";
import { courseSchema } from "@/lib/schemas";
import { listCourses, saveCourse } from "@/server/services/academics";

export const GET = route(["academics.manage", "results.view"], () => listCourses());
export const POST = route("academics.manage", async ({ req, user }) => saveCourse(null, await body(req, courseSchema), user));

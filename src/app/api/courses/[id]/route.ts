import { body, route } from "@/server/route";
import { courseSchema } from "@/lib/schemas";
import { saveCourse } from "@/server/services/academics";

export const PUT = route("academics.manage", async ({ req, params, user }) => saveCourse(params.id, await body(req, courseSchema), user));

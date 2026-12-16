import { body, route } from "@/server/route";
import { enrollSchema } from "@/lib/schemas";
import { enrollStudent } from "@/server/services/students";

export const POST = route("enrollment.manage", async ({ req, params, user }) => enrollStudent(params.id, await body(req, enrollSchema), user));

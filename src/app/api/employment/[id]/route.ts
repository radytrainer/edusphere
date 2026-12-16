import { body, route } from "@/server/route";
import { employmentSchema } from "@/lib/schemas";
import { archiveCareer, saveEmployment } from "@/server/services/careers";

export const PUT = route("careers.manage", async ({ req, params, user }) => saveEmployment(params.id, await body(req, employmentSchema), user));
export const DELETE = route("careers.manage", ({ params, user }) => archiveCareer("employment", params.id, user));

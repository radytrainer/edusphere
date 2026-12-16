import { body, route } from "@/server/route";
import { generationSchema } from "@/lib/schemas";
import { deleteGeneration, getGeneration, updateGeneration } from "@/server/services/academics";

export const GET = route(["students.view_all", "students.view_assigned"], ({ params, user }) => getGeneration(params.id, user));
export const PUT = route("generations.manage", async ({ req, params, user }) => updateGeneration(params.id, await body(req, generationSchema), user));
export const DELETE = route("generations.manage", ({ params, user }) => deleteGeneration(params.id, user));

import { body, route } from "@/server/route";
import { generationSchema } from "@/lib/schemas";
import { createGeneration, listGenerations } from "@/server/services/academics";

export const GET = route(["students.view_all", "students.view_assigned"], ({ user }) => listGenerations(user));
export const POST = route("generations.manage", async ({ req, user }) => createGeneration(await body(req, generationSchema), user));

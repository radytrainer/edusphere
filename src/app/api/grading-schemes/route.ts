import { body, route } from "@/server/route";
import { gradingSchema } from "@/lib/schemas";
import { listSchemes, saveScheme } from "@/server/services/academics";

export const GET = route(["academics.manage", "results.view", "generations.manage"], () => listSchemes());
export const POST = route("academics.manage", async ({ req, user }) => saveScheme(null, await body(req, gradingSchema), user));

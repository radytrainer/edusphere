import { body, route } from "@/server/route";
import { scoresSchema } from "@/lib/schemas";
import { gradebook, saveScores } from "@/server/services/results";

export const GET = route("results.view", ({ params, search, user }) => gradebook(params.id, search.get("classId"), user));
export const PUT = route("results.manage", async ({ req, params, user }) => saveScores(params.id, await body(req, scoresSchema), user));

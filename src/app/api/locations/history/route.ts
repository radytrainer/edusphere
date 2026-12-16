import { body, route } from "@/server/route";
import { locationHistorySchema } from "@/lib/schemas";
import { addHistory, listHistory } from "@/server/services/geo";

export const GET = route("geography.manage", () => listHistory());
export const POST = route("geography.manage", async ({ req, user }) => addHistory(await body(req, locationHistorySchema), user));

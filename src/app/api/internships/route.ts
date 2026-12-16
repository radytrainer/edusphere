import { body, pageParams, route } from "@/server/route";
import { parseFilters } from "@/lib/filters";
import { internshipSchema } from "@/lib/schemas";
import { listInternships, saveInternship } from "@/server/services/careers";

export const GET = route("careers.view", async ({ search, user }) => {
  const { info, range } = pageParams(search);
  return { ...(await listInternships(parseFilters(search), search.get("current") === "true", user, range)), ...info };
});
export const POST = route("careers.manage", async ({ req, user }) => saveInternship(null, await body(req, internshipSchema), user));

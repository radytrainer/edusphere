import { body, pageParams, route } from "@/server/route";
import { parseFilters } from "@/lib/filters";
import { employmentSchema } from "@/lib/schemas";
import { listEmployment, saveEmployment } from "@/server/services/careers";

export const GET = route("careers.view", async ({ search, user }) => {
  const { info, range } = pageParams(search);
  return { ...(await listEmployment(parseFilters(search), user, range)), ...info };
});
export const POST = route("careers.manage", async ({ req, user }) => saveEmployment(null, await body(req, employmentSchema), user));

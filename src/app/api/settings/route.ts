import { body, route } from "@/server/route";
import { schoolSchema } from "@/lib/schemas";
import { getSchool, saveSchool } from "@/server/services/admin";

export const GET = route(null, async () => {
  const { logoKey, ...school } = await getSchool();
  return { ...school, hasLogo: Boolean(logoKey) };
});
export const PUT = route("settings.manage", async ({ req, user }) => saveSchool(await body(req, schoolSchema), user));

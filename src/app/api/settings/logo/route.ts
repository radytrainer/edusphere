import { publicRoute, route } from "@/server/route";
import { badRequest, notFound } from "@/server/errors";
import { getSchool } from "@/server/services/admin";
import { imageResponse, setLogo } from "@/server/services/files";

/** Public, because the visitor page shows it. */
export const GET = publicRoute(async () => {
  const { logoKey } = await getSchool();
  if (!logoKey) throw notFound("Logo");
  return imageResponse(logoKey);
});
export const POST = route("settings.manage", async ({ req, user }) => {
  const file = (await req.formData()).get("file");
  if (!(file instanceof File) || !file.size) throw badRequest("Choose a file");
  return setLogo(file, user);
});
export const DELETE = route("settings.manage", ({ user }) => setLogo(null, user));

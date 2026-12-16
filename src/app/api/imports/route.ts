import { route } from "@/server/route";
import { badRequest } from "@/server/errors";
import { rateLimit } from "@/server/rate-limit";
import { listImports, uploadImport } from "@/server/services/importer";

export const GET = route("data.import", ({ user }) => listImports(user));
export const POST = route("data.import", async ({ req, user }) => {
  await rateLimit(`import:${user.id}`, 40, 3600);
  const file = (await req.formData()).get("file");
  if (!(file instanceof File) || !file.size) throw badRequest("Choose a file");
  return uploadImport(file, user);
});

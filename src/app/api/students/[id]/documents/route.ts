import { route } from "@/server/route";
import { documentCategorySchema } from "@/lib/schemas";
import { assertCan } from "@/server/auth";
import { badRequest } from "@/server/errors";
import { addDocument } from "@/server/services/files";

export const POST = route("students.edit", async ({ req, params, user }) => {
  assertCan(user, "students.view_documents");
  const form = await req.formData(), file = form.get("file");
  if (!(file instanceof File) || !file.size) throw badRequest("Choose a file");
  return addDocument(params.id, file, documentCategorySchema.parse(form.get("category")), user);
});

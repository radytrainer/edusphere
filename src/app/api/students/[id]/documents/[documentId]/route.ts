import { route } from "@/server/route";
import { assertCan } from "@/server/auth";
import { archiveDocument, downloadDocument } from "@/server/services/files";

export const GET = route("students.view_documents", ({ params, user }) => downloadDocument(params.id, params.documentId, user));
export const DELETE = route("students.edit", async ({ params, user }) => {
  assertCan(user, "students.view_documents");
  return archiveDocument(params.id, params.documentId, user);
});

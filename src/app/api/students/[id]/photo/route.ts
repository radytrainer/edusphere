import { route } from "@/server/route";
import { badRequest } from "@/server/errors";
import { getPhoto, setPhoto } from "@/server/services/files";

const upload = (value: FormDataEntryValue | null) => {
  if (!(value instanceof File) || !value.size) throw badRequest("Choose a file");
  return value;
};

export const GET = route(["students.view_all", "students.view_assigned"], ({ params, user }) => getPhoto(params.id, user));
export const POST = route("students.edit", async ({ req, params, user }) => setPhoto(params.id, upload((await req.formData()).get("file")), user));
export const DELETE = route("students.edit", ({ params, user }) => setPhoto(params.id, null, user));

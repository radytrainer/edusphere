import { route } from "@/server/route";
import { setArchived } from "@/server/services/students";

export const POST = route("students.archive", ({ params, user }) => setArchived(params.id, true, user));
export const DELETE = route("students.archive", ({ params, user }) => setArchived(params.id, false, user));

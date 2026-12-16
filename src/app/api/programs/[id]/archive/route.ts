import { route } from "@/server/route";
import { archiveProgram } from "@/server/services/academics";

export const POST = route("programs.manage", ({ params, user }) => archiveProgram(params.id, true, user));
export const DELETE = route("programs.manage", ({ params, user }) => archiveProgram(params.id, false, user));

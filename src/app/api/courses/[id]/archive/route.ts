import { route } from "@/server/route";
import { archiveCourse } from "@/server/services/academics";

export const POST = route("academics.manage", ({ params, user }) => archiveCourse(params.id, true, user));
export const DELETE = route("academics.manage", ({ params, user }) => archiveCourse(params.id, false, user));

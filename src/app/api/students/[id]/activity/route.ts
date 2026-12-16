import { route } from "@/server/route";
import { studentActivity } from "@/server/services/students";

export const GET = route(["students.view_all", "students.view_assigned"], ({ params, user }) => studentActivity(params.id, user));

import { route } from "@/server/route";
import { importTemplate } from "@/server/services/exporter";

export const GET = route("data.import", ({ user }) => importTemplate(user));

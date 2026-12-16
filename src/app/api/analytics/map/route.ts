import { route } from "@/server/route";
import { parseFilters } from "@/lib/filters";
import { mapData } from "@/server/services/analytics";

export const GET = route("dashboard.view", ({ search, user }) => mapData(parseFilters(search), user));

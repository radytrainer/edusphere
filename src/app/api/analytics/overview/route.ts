import { route } from "@/server/route";
import { parseFilters } from "@/lib/filters";
import { overview } from "@/server/services/analytics";

export const GET = route("dashboard.view", ({ search, user }) => overview(parseFilters(search), user));

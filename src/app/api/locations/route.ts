import { route } from "@/server/route";
import { listLocations, searchLocations } from "@/server/services/geo";

export const GET = route(null, ({ search }) => {
  const q = search.get("q")?.trim().slice(0, 80);
  return q ? searchLocations(q) : listLocations(search.get("parent"));
});

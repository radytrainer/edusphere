import { route } from "@/server/route";
import { removeHistory } from "@/server/services/geo";

export const DELETE = route("geography.manage", ({ params, user }) => removeHistory(params.id, user));

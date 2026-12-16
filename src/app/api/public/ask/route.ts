import { clientIp, publicRoute } from "@/server/route";
import { ask, guardPublic } from "@/server/services/public";

/** Open to visitors: answers with counts only. */
export const GET = publicRoute(async ({ req, search }) => {
  await guardPublic(clientIp(req));
  const as = search.get("as");
  return ask((search.get("q") ?? "").slice(0, 300), as === "academic" || as === "generation" ? as : undefined);
});

import { z } from "zod";
import { clientIp, publicRoute } from "@/server/route";
import { guardPublic, publicMap } from "@/server/services/public";

const id = z.preprocess((v) => v || undefined, z.uuid().optional());

/** Open to visitors: students per province, counts only. */
export const GET = publicRoute(async ({ req, search }) => {
  await guardPublic(clientIp(req));
  return publicMap({ generationId: id.parse(search.get("generationId")), programId: id.parse(search.get("programId")) });
});

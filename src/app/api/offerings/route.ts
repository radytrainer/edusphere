import { body, route } from "@/server/route";
import { z } from "zod";
import { offeringSchema } from "@/lib/schemas";
import { listOfferings, saveOffering } from "@/server/services/academics";

const id = z.uuid().optional().catch(undefined);
export const GET = route(["academics.manage", "results.view"], ({ search }) =>
  listOfferings({ programId: id.parse(search.get("programId") ?? undefined), generationYear: { generationId: id.parse(search.get("generationId") ?? undefined) } }));
export const POST = route("academics.manage", async ({ req, user }) => saveOffering(null, await body(req, offeringSchema), user));

import { body, route } from "@/server/route";
import { z } from "zod";
import { classSchema } from "@/lib/schemas";
import { createClass, listClasses } from "@/server/services/academics";

const id = z.uuid().optional().catch(undefined);
export const GET = route(["students.view_all", "students.view_assigned"], ({ user, search }) =>
  listClasses(user, {
    programId: id.parse(search.get("programId") ?? undefined),
    generationYear: { generationId: id.parse(search.get("generationId") ?? undefined) },
    archivedAt: search.get("archived") === "true" ? undefined : null,
  }));
export const POST = route("programs.manage", async ({ req, user }) => createClass(await body(req, classSchema), user));

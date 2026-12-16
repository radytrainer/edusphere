import { route } from "@/server/route";
import { exportTranscript } from "@/server/services/exporter";
import { transcript } from "@/server/services/results";

export const GET = route("results.view", ({ params, user, search }) => (search.get("format") === "pdf" ? exportTranscript(params.id, user) : transcript(params.id, user)));

import { pageParams, route } from "@/server/route";
import { z } from "zod";
import { listAudit } from "@/server/services/admin";

const text = z.string().max(60).optional();
const day = z.iso.date().optional();
/** Days are Cambodian days (UTC+7). */
const at = (iso: string | undefined, addDays = 0) => (iso ? new Date(Date.parse(`${iso}T00:00:00+07:00`) + addDays * 86400_000) : undefined);
export const GET = route("audit.view", async ({ search }) => {
  const get = (key: string) => search.get(key) || undefined;
  const { info, range } = pageParams(search);
  const filters = { recordType: text.parse(get("recordType")), action: text.parse(get("action")), from: at(day.parse(get("from"))), to: at(day.parse(get("to")), 1) };
  return { ...(await listAudit(filters, range)), ...info };
});

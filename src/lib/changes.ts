import { IMPORT_FIELDS } from "./import-fields";

const fieldLabel = (k: string) => IMPORT_FIELDS.find((f) => f.key === k)?.label ?? k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
const text = (v: unknown) => (v === null || v === undefined || v === "" ? "empty" : String(v));
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** Turns the changes stored in an audit entry into readable lines. */
export function changeLines(changes: unknown): string[] {
  if (!isObject(changes)) return [];
  return Object.entries(changes).flatMap(([key, v]) => {
    if (v === null || v === "") return [];
    if (!isObject(v)) return [`${fieldLabel(key)}: ${text(v)}`];
    const hidden = v.to === "[restricted]" || isObject(v.to) || !("to" in v);
    return [hidden ? `${fieldLabel(key)} changed` : `${fieldLabel(key)}: ${text(v.from)} → ${text(v.to)}`];
  });
}

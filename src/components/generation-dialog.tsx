"use client";
import { useApi } from "@/hooks/use-data";
import { api, type Json } from "@/lib/api";
import { GENERATION_STATUS, options } from "@/lib/labels";
import { generationSchema } from "@/lib/schemas";
import { todayISO } from "@/lib/utils";
import type { GenerationRow, SchemeRow } from "@/server/services/academics";
import { FormDialog } from "./ui/form-dialog";

type Editable = Pick<Json<GenerationRow>, "id" | "intakeYear" | "name" | "durationYears" | "status" | "gradingSchemeId" | "notes">;
export function GenerationDialog({ row, onClose }: { row?: Editable; onClose: () => void }) {
  const schemes = useApi<SchemeRow[]>("/grading-schemes").data ?? [];
  return (
    <FormDialog open onOpenChange={onClose} title={row ? `Edit ${row.name}` : "Create generation"} description={row ? undefined : "Year 1 and Year 2 are set up automatically, along with any missing academic years."} schema={generationSchema}
      initial={row ? { intakeYear: row.intakeYear, name: row.name, durationYears: row.durationYears, status: row.status, gradingSchemeId: row.gradingSchemeId ?? "", notes: row.notes ?? "" } : { intakeYear: todayISO().slice(0, 4), name: "", durationYears: 2, status: "ACTIVE", gradingSchemeId: "", notes: "" }}
      submitLabel={row ? "Save" : "Create generation"} success={row ? "Generation updated" : "Generation created"}
      fields={[
        { name: "intakeYear", label: "Intake year", type: "number", required: true }, { name: "name", label: "Name", placeholder: "Automatic", help: "Leave empty to use the graduation year: 2005 + 2 years = Generation 2007" },
        { name: "durationYears", label: "Study duration (years)", type: "number", required: true }, { name: "status", label: "Status", type: "select", required: true, options: options(GENERATION_STATUS) },
        { name: "gradingSchemeId", label: "Grading scheme", type: "select", placeholder: "School default", options: schemes.map((s) => ({ value: s.id, label: s.name })), wide: true }, { name: "notes", label: "Notes", type: "textarea", wide: true },
      ]} onSubmit={(body) => api(row ? `/generations/${row.id}` : "/generations", { method: row ? "PUT" : "POST", body })} />
  );
}

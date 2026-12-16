"use client";
import { useGenerations, useProgramOptions } from "@/hooks/use-reference";
import { api } from "@/lib/api";
import { classSchema, classUpdateSchema } from "@/lib/schemas";
import { FormDialog, type FieldDef } from "./ui/form-dialog";

type Editable = { id: string; name: string; room: string | null; capacity: number | null };
const common: FieldDef[] = [{ name: "name", label: "Class name", required: true, placeholder: "A" }, { name: "room", label: "Room" }, { name: "capacity", label: "Capacity", type: "number" }];
export function ClassFormDialog({ row, generationId, onClose }: { row?: Editable; generationId?: string; onClose: () => void }) {
  const generations = useGenerations().data ?? [], programs = useProgramOptions(true);
  const years = generations.filter((g) => !generationId || g.id === generationId).flatMap((g) => g.years.map((y) => ({ value: y.id, label: `${g.name} · Year ${y.yearLevel}`, hint: y.academicYear.name })));
  return (
    <FormDialog open onOpenChange={onClose} title={row ? "Edit class" : "Create class"} schema={row ? classUpdateSchema : classSchema} submitLabel={row ? "Save" : "Create class"} success={row ? "Class updated" : "Class created"}
      initial={row ? { name: row.name, room: row.room ?? "", capacity: row.capacity ?? "" } : { generationYearId: "", programId: "", name: "", room: "", capacity: "" }}
      fields={row ? common : [{ name: "generationYearId", label: "Generation and study year", type: "select", required: true, options: years, wide: true }, { name: "programId", label: "Program", type: "select", required: true, options: programs, help: programs.length ? undefined : "Create a program first" }, ...common]}
      onSubmit={(body) => api(row ? `/classes/${row.id}` : "/classes", { method: row ? "PUT" : "POST", body })} />
  );
}

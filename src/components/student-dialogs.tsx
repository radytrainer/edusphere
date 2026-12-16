"use client";
import { useClasses } from "@/hooks/use-reference";
import { api } from "@/lib/api";
import { options, STATUS } from "@/lib/labels";
import { enrollSchema, statusChangeSchema } from "@/lib/schemas";
import { todayISO } from "@/lib/utils";
import { FormDialog } from "./ui/form-dialog";
import { Dialog } from "./ui/overlay";

type Close = (done: boolean) => void;
/** Works for one student or many. Many are saved all together or not at all. */
export function StatusDialog({ ids, current, onClose }: { ids: string[]; current?: string; onClose: Close }) {
  let done = false;
  return (
    <FormDialog open onOpenChange={() => onClose(done)} title={ids.length > 1 ? `Change status of ${ids.length} students` : "Change status"} description="The previous status stays in the student's history. Graduating or leaving also ends the current class." schema={statusChangeSchema}
      initial={{ status: "", effectiveDate: todayISO(), reason: "" }} submitLabel="Change status" success="Status changed"
      fields={[{ name: "status", label: "New status", type: "select", required: true, options: options(STATUS).filter((o) => o.value !== current) }, { name: "effectiveDate", label: "Effective date", type: "date", required: true }, { name: "reason", label: "Reason", type: "textarea", wide: true }]}
      onSubmit={async (body) => { await (ids.length > 1 ? api("/students/bulk", { body: { action: "status", ids, ...body } }) : api(`/students/${ids[0]}/status`, { body })); done = true; }} />
  );
}
export function ClassDialog({ ids, generationId, onClose }: { ids: string[]; generationId: string; onClose: Close }) {
  const { data } = useClasses(generationId);
  let done = false;
  return (
    <FormDialog open onOpenChange={() => onClose(done)} title={ids.length > 1 ? `Assign ${ids.length} students to a class` : "Assign or transfer class"} description="A current class is closed and kept in the academic history. Moving to another program's class also changes the program." schema={enrollSchema}
      initial={{ classId: "", startDate: todayISO(), note: "" }} submitLabel="Assign class" success="Class assigned"
      fields={[
        { name: "classId", label: "Class", type: "select", required: true, wide: true, options: (data ?? []).map((c) => ({ value: c.id, label: `${c.program.code} ${c.name} · Year ${c.generationYear.yearLevel}`, hint: c.capacity ? `${c._count.enrollments}/${c.capacity}` : String(c._count.enrollments) })), help: data && !data.length ? "This generation has no classes yet. Create one under Programs & classes." : undefined },
        { name: "startDate", label: "Start date", type: "date", required: true }, { name: "note", label: "Note" },
      ]}
      onSubmit={async (body) => { await (ids.length > 1 ? api("/students/bulk", { body: { action: "class", ids, ...body } }) : api(`/students/${ids[0]}/enroll`, { body })); done = true; }} />
  );
}
export function BulkClassDialog({ students, onClose }: { students: { id: string; generation: { id: string } }[]; onClose: Close }) {
  const generations = new Set(students.map((s) => s.generation.id));
  if (generations.size > 1) return <Dialog open onOpenChange={() => onClose(false)} title="Students are from different generations"><p>Classes belong to one generation. Filter the list by generation, then select the students again.</p></Dialog>;
  return <ClassDialog ids={students.map((s) => s.id)} generationId={students[0].generation.id} onClose={onClose} />;
}

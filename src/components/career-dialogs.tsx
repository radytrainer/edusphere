"use client";
import { useState } from "react";
import { useApi } from "@/hooks/use-data";
import { api, query, type Json } from "@/lib/api";
import { EMPLOYMENT, options } from "@/lib/labels";
import { employmentSchema, internshipSchema } from "@/lib/schemas";
import { displayName } from "@/lib/utils";
import type { EmploymentRow, InternshipRow } from "@/server/services/careers";
import type { StudentListItem } from "@/server/services/students";
import { useSession } from "./session";
import { Select } from "./ui/combobox";
import { Field, Input } from "./ui/core";
import { FormDialog, type FieldDef } from "./ui/form-dialog";
import { Dialog } from "./ui/overlay";

type Row<T> = Partial<Omit<Json<T>, "student">> & { id?: string };
type Props<T> = { studentId: string | null; row?: Row<T>; onClose: () => void };

/** First finds the student when the dialog is opened from a list page. */
function WithStudent({ studentId, title, onClose, children }: { studentId: string | null; title: string; onClose: () => void; children: (id: string) => React.ReactNode }) {
  const [q, setQ] = useState(""), [id, setId] = useState(studentId);
  const { data } = useApi<{ items: StudentListItem[] }>(!id && q.trim().length > 1 ? `/students${query({ q, pageSize: 20 })}` : null);
  if (id) return children(id);
  return (
    <Dialog open onOpenChange={onClose} title={title} description="Find the student first.">
      <div className="grid gap-4">
        <Field label="Search" htmlFor="career-search"><Input id="career-search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or student code" /></Field>
        <Field label="Student"><Select label="Student" value="" onChange={setId} disabled={!data?.items.length} placeholder={q.trim().length < 2 ? "Type a name above" : data?.items.length ? "Select the student" : "No matches"} options={(data?.items ?? []).map((s) => ({ value: s.id, label: displayName(s), hint: s.studentCode }))} /></Field>
      </div>
    </Dialog>
  );
}
const day = (v?: string | null) => v?.slice(0, 10) ?? "";

export function InternshipDialog({ studentId, row, onClose }: Props<InternshipRow>) {
  const title = row ? "Edit internship" : "Add internship";
  return (
    <WithStudent studentId={studentId} title={title} onClose={onClose}>{(id) => (
      <FormDialog open onOpenChange={onClose} title={title} schema={internshipSchema} submitLabel="Save" success="Internship saved"
        initial={{ studentId: id, company: row?.company ?? "", position: row?.position ?? "", startDate: day(row?.startDate), endDate: day(row?.endDate), notes: row?.notes ?? "" }}
        fields={[{ name: "company", label: "Company", required: true }, { name: "position", label: "Position" }, { name: "startDate", label: "Start date", type: "date" }, { name: "endDate", label: "End date", type: "date" }, { name: "notes", label: "Follow-up notes", type: "textarea", wide: true }]}
        onSubmit={(body) => api(`/internships${row?.id ? `/${row.id}` : ""}`, { method: row ? "PUT" : "POST", body })} />
    )}</WithStudent>
  );
}
export function EmploymentDialog({ studentId, row, onClose }: Props<EmploymentRow>) {
  const { can } = useSession(), salary = can("employment.view_salary"), title = row ? "Edit employment" : "Record employment outcome";
  const fields: FieldDef[] = [
    { name: "status", label: "Employment status", type: "select", required: true, options: options(EMPLOYMENT) }, { name: "startDate", label: "Employment date", type: "date" }, { name: "company", label: "Company" }, { name: "position", label: "Job position" },
    ...(salary ? [{ name: "salary", label: "Monthly salary (USD)", type: "number" as const, help: "Visible only to people with salary access" }] : []), { name: "notes", label: "Follow-up notes", type: "textarea", wide: true },
  ];
  return (
    <WithStudent studentId={studentId} title={title} onClose={onClose}>{(id) => (
      <FormDialog open onOpenChange={onClose} title={title} description={row ? undefined : "This becomes the current outcome. Earlier ones stay in the history."} schema={employmentSchema} submitLabel="Save" success="Employment saved"
        initial={{ studentId: id, status: row?.status ?? "", company: row?.company ?? "", position: row?.position ?? "", startDate: day(row?.startDate), notes: row?.notes ?? "", ...(salary ? { salary: row?.salary ?? "" } : {}) }}
        fields={fields} onSubmit={(body) => api(`/employment${row?.id ? `/${row.id}` : ""}`, { method: row ? "PUT" : "POST", body })} />
    )}</WithStudent>
  );
}

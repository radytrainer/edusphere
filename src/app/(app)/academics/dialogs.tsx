"use client";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { z } from "zod";
import { Select } from "@/components/ui/combobox";
import { Button, Checkbox, Field, Input } from "@/components/ui/core";
import { Dialog } from "@/components/ui/overlay";
import { useAction, useApi } from "@/hooks/use-data";
import { useAcademicYears } from "@/hooks/use-reference";
import { api, type Json } from "@/lib/api";
import { gradingSchema, offeringSchema } from "@/lib/schemas";
import type { CourseRow, OfferingRow, SchemeRow } from "@/server/services/academics";

const messages = (error: z.ZodError) =>
  Object.fromEntries(error.issues.map((i) => [String(i.path[0]), i.path.length > 1 ? `Row ${Number(i.path[1]) + 1}: ${i.message}` : i.message]));

type EditorProps<R> = { rows: R[]; onChange: (r: R[]) => void; columns: { key: keyof R & string; label: string; numeric?: boolean; className: string }[]; blank: R; addLabel: string };
/** Rows of small inputs, shared by assessments and grade rules. */
function RowsEditor<R extends Record<string, string>>({ rows, onChange, columns, blank, addLabel }: EditorProps<R>) {
  return (
    <div className="grid gap-2">
      {rows.map((r, i) => (
        <div key={i} className="flex items-end gap-2">
          {columns.map((c) => (
            <label key={c.key} className={c.className}>
              <span className={i ? "sr-only" : "mb-1 block text-[13px] text-muted-foreground"}>{c.label}</span>
              <Input aria-label={`${c.label}, row ${i + 1}`} inputMode={c.numeric ? "decimal" : undefined} value={r[c.key]} onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, [c.key]: e.target.value } : x)))} />
            </label>
          ))}
          <Button variant="ghost" size="icon" aria-label={`Remove row ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 /></Button>
        </div>
      ))}
      <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => onChange([...rows, blank])}><Plus />{addLabel}</Button>
    </div>
  );
}

type Assessment = { id: string; name: string; weight: string; maxScore: string };
const DEFAULT_ASSESSMENTS: Assessment[] = [["Assignment", "30"], ["Midterm", "30"], ["Final exam", "40"]].map(([name, weight]) => ({ id: "", name, weight, maxScore: "100" }));

export function OfferingDialog({ row, generationYearId, academicYearId, programId, onClose }: { row?: Json<OfferingRow>; generationYearId: string; academicYearId: string; programId: string; onClose: () => void }) {
  const courses = (useApi<CourseRow[]>("/courses").data ?? []).filter((c) => !c.archivedAt || c.id === row?.courseId);
  const terms = useAcademicYears().data?.find((y) => y.id === academicYearId)?.terms ?? [];
  const { run, pending } = useAction();
  const [courseId, setCourse] = useState(row?.courseId ?? ""), [termId, setTerm] = useState(row?.termId ?? ""), [credits, setCredits] = useState(row ? String(Number(row.credits)) : "3");
  const [list, setList] = useState<Assessment[]>(row ? row.assessments.map((a) => ({ id: a.id, name: a.name, weight: String(Number(a.weight)), maxScore: String(Number(a.maxScore)) })) : DEFAULT_ASSESSMENTS);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const sum = list.reduce((s, a) => s + (Number(a.weight) || 0), 0);
  const save = async () => {
    const parsed = offeringSchema.safeParse({ generationYearId, programId, courseId, termId, credits, assessments: list.map(({ id, ...a }) => (id ? { id, ...a } : a)) });
    setErrors(parsed.success ? {} : messages(parsed.error));
    if (parsed.success && (await run(() => api(`/offerings${row ? `/${row.id}` : ""}`, { method: row ? "PUT" : "POST", body: parsed.data }), "Curriculum saved"))) onClose();
  };
  return (
    <Dialog open onOpenChange={onClose} title={row ? `Edit ${row.course.name}` : "Add course to curriculum"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Course" required error={errors.courseId} className="sm:col-span-2"><Select label="Course" options={courses.map((c) => ({ value: c.id, label: c.name, hint: c.code }))} value={courseId} onChange={setCourse} invalid={Boolean(errors.courseId)} /></Field>
        <Field label="Term" required error={errors.termId} help={terms.length ? undefined : "This academic year has no terms yet. Add them under Years & terms."}><Select label="Term" options={terms.map((t) => ({ value: t.id, label: t.name }))} value={termId} onChange={setTerm} invalid={Boolean(errors.termId)} /></Field>
        <Field label="Credits" htmlFor="credits" required error={errors.credits}><Input id="credits" inputMode="decimal" value={credits} onChange={(e) => setCredits(e.target.value)} /></Field>
        <Field label="Assessments" error={errors.assessments} help={`Weights add up to ${sum}%`} className="sm:col-span-2">
          <RowsEditor rows={list} onChange={setList} blank={{ id: "", name: "", weight: "", maxScore: "100" }} addLabel="Add assessment"
            columns={[{ key: "name", label: "Name", className: "min-w-0 flex-1" }, { key: "weight", label: "Weight %", numeric: true, className: "w-20" }, { key: "maxScore", label: "Max score", numeric: true, className: "w-22" }]} />
        </Field>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={pending} onClick={() => void save()}>Save</Button></div>
    </Dialog>
  );
}

const DEFAULT_RULES = [{ letter: "A", minPercent: "80", gradePoint: "4", description: "" }, { letter: "F", minPercent: "0", gradePoint: "0", description: "" }];
export function SchemeDialog({ row, onClose }: { row?: Json<SchemeRow>; onClose: () => void }) {
  const { run, pending } = useAction();
  const [name, setName] = useState(row?.name ?? ""), [passMark, setPass] = useState(row ? String(Number(row.passMark)) : "50"), [isDefault, setDefault] = useState(row?.isDefault ?? false);
  const [rules, setRules] = useState(row ? row.rules.map((r) => ({ letter: r.letter, minPercent: String(Number(r.minPercent)), gradePoint: String(Number(r.gradePoint)), description: r.description ?? "" })) : DEFAULT_RULES);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = async () => {
    const parsed = gradingSchema.safeParse({ name, passMark, isDefault, rules });
    setErrors(parsed.success ? {} : messages(parsed.error));
    if (parsed.success && (await run(() => api(`/grading-schemes${row ? `/${row.id}` : ""}`, { method: row ? "PUT" : "POST", body: parsed.data }), "Grading scheme saved"))) onClose();
  };
  return (
    <Dialog open onOpenChange={onClose} title={row ? `Edit ${row.name}` : "Add grading scheme"} description={row ? "Grades are calculated from scores, so past grades that use this scheme change too. To keep them, add a new scheme and choose it for new generations." : undefined}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="scheme-name" required error={errors.name}><Input id="scheme-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Pass mark (%)" htmlFor="scheme-pass" required error={errors.passMark}><Input id="scheme-pass" inputMode="decimal" value={passMark} onChange={(e) => setPass(e.target.value)} /></Field>
        <Field label="Grades" error={errors.rules} className="sm:col-span-2">
          <RowsEditor rows={rules} onChange={setRules} blank={{ letter: "", minPercent: "", gradePoint: "", description: "" }} addLabel="Add grade"
            columns={[{ key: "letter", label: "Grade", className: "w-16" }, { key: "minPercent", label: "From %", numeric: true, className: "w-20" }, { key: "gradePoint", label: "Points", numeric: true, className: "w-18" }, { key: "description", label: "Meaning", className: "min-w-0 flex-1" }]} />
        </Field>
        <label className="flex items-center gap-2.5 font-medium sm:col-span-2"><Checkbox checked={isDefault} disabled={row?.isDefault} onChange={(e) => setDefault(e.target.checked)} />Use as the school default</label>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={pending} onClick={() => void save()}>Save</Button></div>
    </Dialog>
  );
}

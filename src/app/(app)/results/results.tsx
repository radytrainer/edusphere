"use client";
import { ClipboardCheck, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type KeyboardEvent } from "react";
import { PageHeader, StudentName } from "@/components/common";
import { useSession } from "@/components/session";
import { Select } from "@/components/ui/combobox";
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Skeleton } from "@/components/ui/core";
import { useAction, useApi, useUrlState } from "@/hooks/use-data";
import { useClasses, useGenerationOptions, useProgramOptions } from "@/hooks/use-reference";
import { api, query, type Json } from "@/lib/api";
import { finalPercent, gradeFor, mean } from "@/lib/grading";
import type { OfferingRow } from "@/server/services/academics";
import type { Gradebook } from "@/server/services/results";

export function Results() {
  const { get, set } = useUrlState(), generations = useGenerationOptions(), programs = useProgramOptions(), { can } = useSession();
  const generationId = get("generationId"), programId = get("programId"), ready = Boolean(generationId && programId);
  const offerings = useApi<OfferingRow[]>(ready ? `/offerings${query({ generationId, programId })}` : null);
  const offering = ready ? offerings.data?.find((o) => o.id === get("course")) : undefined;
  const classes = (useClasses(ready ? generationId : null, programId).data ?? []).filter((c) => c.generationYearId === offering?.generationYearId);
  const classId = classes.some((c) => c.id === get("classId")) ? get("classId") : "";
  return (
    <>
      <PageHeader title="Results" description="Choose a course, then enter scores. Final grades are calculated for you." actions={can("reports.view") && <Button asChild variant="outline"><Link href="/reports?report=academic">Performance report</Link></Button>} />
      <Card className="mb-4 grid gap-4 p-4 sm:grid-cols-2 md:p-5 lg:grid-cols-4">
        <Field label="Generation"><Select label="Generation" options={generations} value={generationId} onChange={(v) => set({ generationId: v, course: null, classId: null })} /></Field>
        <Field label="Program"><Select label="Program" options={programs} value={programId} onChange={(v) => set({ programId: v, course: null, classId: null })} /></Field>
        <Field label="Course" help={ready && offerings.data?.length === 0 ? "No courses are planned for this generation and program" : undefined}>
          <Select label="Course" disabled={!ready || !offerings.data?.length} options={(offerings.data ?? []).map((o) => ({ value: o.id, label: o.course.name, hint: `Y${o.generationYear.yearLevel} ${o.term.name}` }))} value={offering?.id ?? ""} onChange={(v) => set({ course: v, classId: null })} />
        </Field>
        <Field label="Class"><Select label="Class" clearable disabled={!offering} placeholder="All classes" options={classes.map((c) => ({ value: c.id, label: `${c.program.code} ${c.name}` }))} value={classId} onChange={(v) => set({ classId: v })} /></Field>
      </Card>
      {offerings.error ? <Card><ErrorState message={offerings.error.message} /></Card> : offering ? <GradebookView key={`${offering.id}:${classId}`} offeringId={offering.id} classId={classId} /> : (
        <Card><EmptyState icon={ClipboardCheck} title="Choose a course">Pick a generation, program and course above to see or enter scores.</EmptyState></Card>
      )}
    </>
  );
}

type Student = Json<Gradebook>["students"][number];
type Def = { id: string; name: string; weight: number; maxScore: number };
const saved = (s: Student, a: string) => (s.scores[a] === undefined ? "" : String(s.scores[a]));
const isBad = (v: string, max: number) => v.trim() !== "" && !(/^\d+(\.\d{1,2})?$/.test(v.trim()) && Number(v) <= max);

function GradebookView({ offeringId, classId }: { offeringId: string; classId: string }) {
  const { data, error, refetch } = useApi<Gradebook>(`/offerings/${offeringId}/scores${query({ classId })}`), { can } = useSession(), { run, pending } = useAction();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const dirty = Object.keys(edits).length, editable = can("results.manage");
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  if (error) return <Card><ErrorState message={error.message} retry={() => void refetch()} /></Card>;
  if (!data || data.offering.id !== offeringId) return <Skeleton className="h-96" />;
  if (!data.students.length) return <Card><EmptyState icon={Users} title="No students in this course">Students appear here when they belong to this generation and program.</EmptyState></Card>;

  const defs: Def[] = data.offering.assessments.map((a) => ({ id: a.id, name: a.name, weight: Number(a.weight), maxScore: Number(a.maxScore) }));
  const valueOf = (s: Student, a: string) => edits[`${s.id}|${a}`] ?? saved(s, a);
  const finalOf = (s: Student) => finalPercent(defs, Object.fromEntries(defs.flatMap((a) => { const v = valueOf(s, a.id); return v.trim() === "" || isBad(v, a.maxScore) ? [] : [[a.id, Number(v)]]; })));
  const change = (s: Student, a: string, v: string) => setEdits((e) => { const n = { ...e }, k = `${s.id}|${a}`; if (v === saved(s, a)) delete n[k]; else n[k] = v; return n; });
  const invalid = Object.entries(edits).some(([k, v]) => isBad(v, defs.find((d) => d.id === k.split("|")[1])!.maxScore));
  const save = async () => {
    const scores = Object.entries(edits).map(([k, v]) => { const [studentId, assessmentId] = k.split("|"); return { studentId, assessmentId, score: v.trim() === "" ? null : Number(v) }; });
    if (await run(() => api(`/offerings/${offeringId}/scores`, { method: "PUT", body: { scores } }), "Scores saved")) setEdits({});
  };
  const finals = data.students.map(finalOf).flatMap((f) => (f?.complete ? [f.percent] : []));
  /** Enter and the arrow keys move between students, as in a spreadsheet. */
  const move = (e: KeyboardEvent<HTMLInputElement>) => {
    const d = e.key === "ArrowDown" || e.key === "Enter" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const [layout, r, c] = e.currentTarget.dataset.cell!.split("-");
    document.querySelector<HTMLInputElement>(`[data-cell="${layout}-${Number(r) + d}-${c}"]`)?.focus();
  };
  const input = (s: Student, a: Def, cell: string) => {
    const v = valueOf(s, a.id);
    return editable
      ? <Input data-cell={cell} inputMode="decimal" aria-label={`${a.name} score for ${s.studentCode}`} aria-invalid={isBad(v, a.maxScore) || undefined} value={v} onChange={(e) => change(s, a.id, e.target.value)} onFocus={(e) => e.target.select()} onKeyDown={move} className="w-20 text-right tabular-nums" />
      : <span className="tabular-nums">{v || "–"}</span>;
  };
  const grade = (s: Student) => {
    const f = finalOf(s), g = f?.complete && data.scheme ? gradeFor(f.percent, data.scheme) : null;
    if (!f) return <span>–</span>;
    return <span className="inline-flex items-center gap-2 tabular-nums"><span className={f.complete ? "font-medium" : "text-muted-foreground"}>{f.percent}%</span>{g ? <Badge tone={g.passed ? "green" : "red"}>{g.letter}</Badge> : <Badge>In progress</Badge>}</span>;
  };
  return (
    <Card>
      <div className="sticky top-14 z-10 flex flex-wrap items-center justify-between gap-3 rounded-t-xl bg-card px-4 py-4 md:px-5">
        <div>
          <h2 className="text-[15px] font-semibold">{data.offering.course.name}</h2>
          <p className="text-[13px] text-muted-foreground">{data.students.length} students · {finals.length} complete{finals.length > 0 && ` · average ${mean(finals)}%`} · grading: {data.scheme?.name ?? "none"}</p>
        </div>
        {editable && <div className="flex items-center gap-2">{dirty > 0 && <Button variant="ghost" onClick={() => setEdits({})}>Discard</Button>}<Button disabled={!dirty || invalid} loading={pending} onClick={() => void save()}>{dirty ? `Save ${dirty} ${dirty === 1 ? "change" : "changes"}` : "Saved"}</Button></div>}
      </div>
      {invalid && <p role="alert" className="mx-4 mb-3 rounded-lg bg-danger-soft px-3 py-2 text-danger md:mx-5">Some scores are not numbers or exceed the maximum. Correct them to save.</p>}
      <ul className="divide-y border-t md:hidden">
        {data.students.map((s, r) => (
          <li key={s.id} className="px-4 py-3">
            <div className="flex items-start justify-between gap-2"><StudentName student={s} code={s.studentCode} />{grade(s)}</div>
            <div className="mt-2 flex flex-wrap gap-3">{defs.map((a, c) => <label key={a.id} className="text-[13px] text-muted-foreground"><span className="mb-1 block">{a.name} /{a.maxScore}</span>{input(s, a, `m-${r}-${c}`)}</label>)}</div>
          </li>
        ))}
      </ul>
      <div className="relative hidden overflow-x-auto border-t md:block">
        <table className="w-full text-left">
          <thead><tr className="border-b bg-background/60 text-[13px] text-muted-foreground">
            <th scope="col" className="h-12 px-5 font-medium">Student</th>
            {defs.map((a) => <th key={a.id} scope="col" className="px-3 font-medium">{a.name}<span className="block text-xs font-normal">out of {a.maxScore}, {a.weight}%</span></th>)}
            <th scope="col" className="px-5 font-medium">Final</th>
          </tr></thead>
          <tbody>
            {data.students.map((s, r) => (
              <tr key={s.id} className="border-b last:border-0">
                <td className="px-5 py-1.5"><StudentName student={s} code={s.studentCode} href={`/students/${s.id}?tab=results`} /></td>
                {defs.map((a, c) => <td key={a.id} className="px-3">{input(s, a, `t-${r}-${c}`)}</td>)}
                <td className="px-5 whitespace-nowrap">{grade(s)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

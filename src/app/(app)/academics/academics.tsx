"use client";
import { Archive, ArchiveRestore, BookOpen, CalendarRange, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common";
import { Select } from "@/components/ui/combobox";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Skeleton } from "@/components/ui/core";
import { FormDialog } from "@/components/ui/form-dialog";
import { Tab, TabPanel, Tabs, TabsList, useConfirm } from "@/components/ui/overlay";
import { useAction, useApi, useUrlState } from "@/hooks/use-data";
import { useAcademicYears, useGenerationOptions, useGenerations, useProgramOptions } from "@/hooks/use-reference";
import { api, query, type Json } from "@/lib/api";
import { datesFor } from "@/lib/school-year";
import { academicYearSchema, courseSchema, termSchema } from "@/lib/schemas";
import { fmtDate } from "@/lib/utils";
import type { AcademicYearRow, CourseRow, OfferingRow, SchemeRow } from "@/server/services/academics";
import { OfferingDialog, SchemeDialog } from "./dialogs";

const IconButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <Button variant="ghost" size="icon" aria-label={label} onClick={onClick}>{children}</Button>
);

export function Academics() {
  const { get, set } = useUrlState();
  return (
    <>
      <PageHeader title="Academic setup" description="Years, courses and grading. Each generation has its own curriculum, so changes never alter past records." />
      <Tabs value={get("tab") || "years"} onValueChange={(v) => set({ tab: v })}>
        <TabsList><Tab value="years">Years & terms</Tab><Tab value="courses">Courses</Tab><Tab value="curriculum">Curriculum</Tab><Tab value="grading">Grading</Tab></TabsList>
        <TabPanel value="years"><Years /></TabPanel>
        <TabPanel value="courses"><Courses /></TabPanel>
        <TabPanel value="curriculum"><Curriculum /></TabPanel>
        <TabPanel value="grading"><Grading /></TabPanel>
      </Tabs>
    </>
  );
}

const APPLY_TO = [{ value: "one", label: "Only this year" }, { value: "later", label: "This year and all later years" }, { value: "all", label: "All years" }];
type Year = Json<AcademicYearRow>;
type Term = Year["terms"][number];
function Years() {
  const { data, error } = useAcademicYears(), confirm = useConfirm(), { run } = useAction();
  const [year, setYear] = useState<Year | true | null>(null), [term, setTerm] = useState<{ year: Year; row?: Term } | null>(null);
  const remove = async (path: string, name: string) => {
    if (await confirm({ title: `Delete ${name}?`, description: "Only unused records can be deleted.", confirmLabel: "Delete", danger: true })) void run(() => api(path, { method: "DELETE" }), "Deleted");
  };
  if (error) return <Card><ErrorState message={error.message} /></Card>;
  if (!data) return <Skeleton className="h-96" />;
  const next = (data[0]?.year ?? new Date().getFullYear() - 1) + 1;
  const proposal = datesFor(data.map((y) => ({ year: y.year, startDate: y.startDate.slice(0, 10), endDate: y.endDate.slice(0, 10) })), next);
  return (
    <>
      <div className="mb-4 flex justify-end"><Button onClick={() => setYear(true)}><Plus />Add academic year</Button></div>
      {!data.length ? <Card><EmptyState icon={CalendarRange} title="No academic years yet">They are also created automatically with each generation.</EmptyState></Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((y) => (
            <Card key={y.id}>
              <CardHeader title={y.name} description={`${fmtDate(y.startDate)} – ${fmtDate(y.endDate)}`} actions={
                <span className="-mr-2 flex">
                  <IconButton label={`Edit ${y.name}`} onClick={() => setYear(y)}><Pencil /></IconButton>
                  {!y.generations.length && !y.terms.length && <IconButton label={`Delete ${y.name}`} onClick={() => void remove(`/academic-years/${y.id}`, y.name)}><Trash2 /></IconButton>}
                </span>
              } />
              <div className="border-t px-4 py-3 md:px-5">
                <p className="mb-2 text-[13px] text-muted-foreground">{y.generations.map((g) => `${g.generation.name} (Year ${g.yearLevel})`).join(", ") || "No generation studies in this year"}</p>
                <ul>
                  {y.terms.map((t) => (
                    <li key={t.id} className="flex items-center justify-between">
                      <span><span className="font-medium">{t.name}</span> <span className="text-[13px] text-muted-foreground">{t.startDate && `${fmtDate(t.startDate)} – ${fmtDate(t.endDate)}`}</span></span>
                      <span className="-mr-2 flex">
                        <IconButton label={`Edit ${t.name}`} onClick={() => setTerm({ year: y, row: t })}><Pencil /></IconButton>
                        <IconButton label={`Delete ${t.name}`} onClick={() => void remove(`/terms/${t.id}`, `${t.name} of ${y.name}`)}><Trash2 /></IconButton>
                      </span>
                    </li>
                  ))}
                </ul>
                <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setTerm({ year: y })}><Plus />Add term</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {year && (
        <FormDialog open onOpenChange={() => setYear(null)} title={year === true ? "Add academic year" : `Edit ${year.name}`} schema={academicYearSchema} submitLabel="Save" success="Academic year saved"
          initial={year === true ? { ...proposal, name: "", applyTo: "one" } : { year: year.year, name: year.name, startDate: year.startDate.slice(0, 10), endDate: year.endDate.slice(0, 10), applyTo: "one" }}
          description="Use the dates set by the ministry. They can differ every year."
          fields={[{ name: "year", label: "Starting year", type: "number", required: true }, { name: "name", label: "Name", placeholder: "Automatic", help: "Leave empty to name it after the dates" }, { name: "startDate", label: "Start date", type: "date", required: true }, { name: "endDate", label: "End date", type: "date", required: true },
            ...(year === true ? [] : [{ name: "applyTo", label: "Apply these dates to", type: "select" as const, required: true, wide: true, options: APPLY_TO, help: "Other years get the same days and months. Term dates that no longer fit are moved with the year." }])]}
          onSubmit={async (body) => {
            const r = await api<{ updatedYears: number; movedTerms: number }>(`/academic-years${year === true ? "" : `/${year.id}`}`, { method: year === true ? "POST" : "PUT", body });
            if (r.movedTerms) toast.info(`${r.movedTerms} terms were moved to fit the new dates. Please check them.`);
          }} />
      )}
      {term && (
        <FormDialog open onOpenChange={() => setTerm(null)} title={term.row ? `Edit ${term.row.name}` : `Add term to ${term.year.name}`} schema={termSchema} submitLabel="Save" success="Term saved"
          initial={{ academicYearId: term.year.id, name: term.row?.name ?? `Term ${term.year.terms.length + 1}`, sequence: term.row?.sequence ?? term.year.terms.length + 1, startDate: term.row?.startDate?.slice(0, 10) ?? "", endDate: term.row?.endDate?.slice(0, 10) ?? "" }}
          fields={[{ name: "name", label: "Name", required: true }, { name: "sequence", label: "Order in the year", type: "number", required: true }, { name: "startDate", label: "Start date", type: "date" }, { name: "endDate", label: "End date", type: "date" }]}
          onSubmit={(body) => api(`/terms${term.row ? `/${term.row.id}` : ""}`, { method: term.row ? "PUT" : "POST", body })} />
      )}
    </>
  );
}

function Courses() {
  const { data, error } = useApi<CourseRow[]>("/courses"), [edit, setEdit] = useState<Json<CourseRow> | true | null>(null), { run } = useAction();
  if (error) return <Card><ErrorState message={error.message} /></Card>;
  if (!data) return <Skeleton className="h-64" />;
  return (
    <>
      <div className="mb-4 flex justify-end"><Button onClick={() => setEdit(true)}><Plus />Add course</Button></div>
      <Card>
        {!data.length ? <EmptyState icon={BookOpen} title="No courses yet">Add the courses you teach, then plan them per generation under Curriculum.</EmptyState> : (
          <ul className="divide-y">
            {data.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2 md:px-5">
                <span className="min-w-0">
                  <span className="font-medium">{c.name}</span> {c.archivedAt && <Badge>Archived</Badge>}
                  <span className="block text-[13px] text-muted-foreground">{c.code} · planned {c._count.offerings} times{c.description && ` · ${c.description}`}</span>
                </span>
                <span className="flex">
                  <IconButton label={`Edit ${c.name}`} onClick={() => setEdit(c)}><Pencil /></IconButton>
                  <IconButton label={`${c.archivedAt ? "Restore" : "Archive"} ${c.name}`} onClick={() => void run(() => api(`/courses/${c.id}/archive`, { method: c.archivedAt ? "DELETE" : "POST" }), c.archivedAt ? "Course restored" : "Course archived")}>{c.archivedAt ? <ArchiveRestore /> : <Archive />}</IconButton>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {edit && (
        <FormDialog open onOpenChange={() => setEdit(null)} title={edit === true ? "Add course" : `Edit ${edit.name}`} schema={courseSchema} submitLabel="Save" success="Course saved"
          initial={edit === true ? { code: "", name: "", description: "" } : { code: edit.code, name: edit.name, description: edit.description ?? "" }}
          fields={[{ name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }, { name: "description", label: "Description", type: "textarea", wide: true }]}
          onSubmit={(body) => api(`/courses${edit === true ? "" : `/${edit.id}`}`, { method: edit === true ? "POST" : "PUT", body })} />
      )}
    </>
  );
}

type Offering = Json<OfferingRow>;
function Curriculum() {
  const { get, set } = useUrlState(), generations = useGenerationOptions(), programs = useProgramOptions(), all = useGenerations().data, confirm = useConfirm(), { run } = useAction();
  const generationId = get("generationId") || (all?.[0]?.id ?? ""), programId = get("programId") || (programs[0]?.value ?? ""), ready = Boolean(generationId && programId);
  const { data, error } = useApi<OfferingRow[]>(ready ? `/offerings${query({ generationId, programId })}` : null), [edit, setEdit] = useState<{ yearId: string; row?: Offering } | null>(null);
  const generation = all?.find((g) => g.id === generationId);
  const remove = async (o: Offering) => {
    if (await confirm({ title: `Remove ${o.course.name}?`, description: "Courses with scores cannot be removed.", confirmLabel: "Remove", danger: true })) void run(() => api(`/offerings/${o.id}`, { method: "DELETE" }), "Course removed");
  };
  return (
    <>
      <div className="mb-4 grid max-w-xl gap-2 sm:grid-cols-2">
        <Select label="Generation" options={generations} value={generationId} onChange={(v) => set({ generationId: v })} />
        <Select label="Program" options={programs} value={programId} onChange={(v) => set({ programId: v })} />
      </div>
      {error ? <Card><ErrorState message={error.message} /></Card> : !ready ? <Card><EmptyState icon={BookOpen} title="Nothing to plan yet">Create a generation and a program first.</EmptyState></Card> : !data ? <Skeleton className="h-64" /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {generation?.years.map((y) => {
            const list = data.filter((o) => o.generationYearId === y.id);
            return (
              <Card key={y.id}>
                <CardHeader title={`Year ${y.yearLevel}`} description={`Academic year ${y.academicYear.name}, ${list.reduce((s, o) => s + Number(o.credits), 0)} credits`} actions={<Button size="sm" variant="outline" onClick={() => setEdit({ yearId: y.id })}><Plus />Add course</Button>} />
                {list.length ? (
                  <ul className="divide-y border-t">
                    {list.map((o) => (
                      <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-2 md:px-5">
                        <span className="min-w-0"><span className="font-medium">{o.course.name}</span><span className="block text-[13px] text-muted-foreground">{o.term.name} · {Number(o.credits)} credits · {o.assessments.map((a) => `${a.name} ${Number(a.weight)}%`).join(", ")}</span></span>
                        <span className="flex shrink-0"><IconButton label={`Edit ${o.course.name}`} onClick={() => setEdit({ yearId: y.id, row: o })}><Pencil /></IconButton><IconButton label={`Remove ${o.course.name}`} onClick={() => void remove(o)}><Trash2 /></IconButton></span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="border-t px-5 py-8 text-center text-muted-foreground">No courses planned for this year.</p>}
              </Card>
            );
          })}
        </div>
      )}
      {edit && generation && (
        <OfferingDialog row={edit.row} generationYearId={edit.yearId} academicYearId={generation.years.find((y) => y.id === edit.yearId)!.academicYearId} programId={programId} onClose={() => setEdit(null)} />
      )}
    </>
  );
}

function Grading() {
  const { data, error } = useApi<SchemeRow[]>("/grading-schemes"), [edit, setEdit] = useState<Json<SchemeRow> | true | null>(null);
  if (error) return <Card><ErrorState message={error.message} /></Card>;
  if (!data) return <Skeleton className="h-64" />;
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3"><p className="text-muted-foreground">A generation uses the default scheme unless another is chosen for it.</p><Button onClick={() => setEdit(true)}><Plus />Add scheme</Button></div>
      <div className="grid gap-4 md:grid-cols-2">
        {data.map((s) => (
          <Card key={s.id}>
            <CardHeader title={<>{s.name} {s.isDefault && <Badge tone="blue">Default</Badge>}</>} description={`Pass mark ${Number(s.passMark)}%`} actions={<IconButton label={`Edit ${s.name}`} onClick={() => setEdit(s)}><Pencil /></IconButton>} />
            <table className="w-full border-t text-left">
              <thead className="text-[13px] text-muted-foreground"><tr><th scope="col" className="px-5 py-2 font-medium">Grade</th><th scope="col" className="font-medium">From</th><th scope="col" className="font-medium">Points</th><th scope="col" className="pr-5 font-medium">Meaning</th></tr></thead>
              <tbody>{s.rules.map((r) => <tr key={r.id} className="border-t"><td className="px-5 py-2 font-medium">{r.letter}</td><td>{Number(r.minPercent)}%</td><td>{Number(r.gradePoint)}</td><td className="pr-5">{r.description}</td></tr>)}</tbody>
            </table>
          </Card>
        ))}
      </div>
      {edit && <SchemeDialog row={edit === true ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

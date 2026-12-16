"use client";
import { Archive, ArchiveRestore, BookOpen, Pencil, Plus, School } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ClassFormDialog } from "@/components/class-dialog";
import { DataTable, PageHeader, type TableColumn } from "@/components/common";
import { useSession } from "@/components/session";
import { Select } from "@/components/ui/combobox";
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from "@/components/ui/core";
import { FormDialog } from "@/components/ui/form-dialog";
import { Tab, TabPanel, Tabs, TabsList, useConfirm } from "@/components/ui/overlay";
import { useAction, useUrlState } from "@/hooks/use-data";
import { useClasses, useGenerationOptions, useProgramOptions, usePrograms } from "@/hooks/use-reference";
import { api, type Json } from "@/lib/api";
import { programSchema } from "@/lib/schemas";
import { fmtNumber } from "@/lib/utils";
import type { ClassRow, ProgramRow } from "@/server/services/academics";

type P = Json<ProgramRow>;
export function Programs() {
  const { can } = useSession(), manage = can("programs.manage"), { get, set } = useUrlState(), confirm = useConfirm(), { run } = useAction();
  const programs = usePrograms(), generationId = get("generationId"), programId = get("programId"), classes = useClasses(generationId || undefined, programId || undefined);
  const generationOptions = useGenerationOptions(), programOptions = useProgramOptions();
  const [edit, setEdit] = useState<P | true | null>(null), [newClass, setNewClass] = useState(false), tab = get("tab") || "programs";
  const archive = async (p: P) => { if (p.archivedAt || (await confirm({ title: `Archive ${p.code}?`, description: "It can no longer be chosen for new students or classes. Existing records keep it.", confirmLabel: "Archive" }))) void run(() => api(`/programs/${p.id}/archive`, { method: p.archivedAt ? "DELETE" : "POST" }), p.archivedAt ? "Program restored" : "Program archived"); };
  const columns: TableColumn<Json<ClassRow>>[] = [
    { key: "name", label: "Class", cell: (c) => <Link href={`/classes/${c.id}`} className="font-medium hover:text-primary hover:underline dark:hover:text-ring">{c.program.code} {c.name}</Link> },
    { key: "generation", label: "Generation", cell: (c) => c.generationYear.generation.name }, { key: "year", label: "Study year", cell: (c) => `Year ${c.generationYear.yearLevel} (${c.generationYear.academicYear.name})` }, { key: "room", label: "Room", cell: (c) => c.room ?? "–" },
    { key: "students", label: "Students", numeric: true, cell: (c) => `${c._count.enrollments}${c.capacity ? ` / ${c.capacity}` : ""}` }, { key: "staff", label: "Teachers", cell: (c) => c.staff.map((s) => s.user.name).join(", ") || "–" },
  ];
  return (
    <>
      <PageHeader title="Programs & classes" actions={manage && (tab === "classes" ? <Button onClick={() => setNewClass(true)}><Plus />Create class</Button> : <Button onClick={() => setEdit(true)}><Plus />Create program</Button>)} />
      <Tabs value={tab} onValueChange={(v) => set({ tab: v })}>
        <TabsList><Tab value="programs">Programs</Tab><Tab value="classes">Classes</Tab></TabsList>
        <TabPanel value="programs">
          {programs.error ? <Card><ErrorState message={programs.error.message} /></Card> : !programs.data ? <Skeleton className="h-48" /> : !programs.data.length ? <Card><EmptyState icon={BookOpen} title="No programs yet" action={manage && <Button onClick={() => setEdit(true)}>Create program</Button>}>Add each study program the school offers, with a short code such as WEP.</EmptyState></Card> : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{programs.data.map((p) => (
              <Card key={p.id} className="flex flex-col p-4 md:p-5">
                <div className="flex items-start justify-between gap-2"><h2 className="text-lg font-semibold">{p.code}</h2>{p.archivedAt && <Badge>Archived</Badge>}</div>
                <p>{p.name}</p>{p.nameKm && <p lang="km" className="text-muted-foreground">{p.nameKm}</p>}{p.description && <p className="mt-1 text-muted-foreground">{p.description}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4"><span className="text-muted-foreground"><Link className="font-medium text-foreground hover:underline" href={`/students?programId=${p.id}`}>{fmtNumber(p._count.students)} students</Link> · {p._count.classes} classes</span>
                  {manage && <span className="flex"><Button variant="ghost" size="icon" aria-label={`Edit ${p.code}`} onClick={() => setEdit(p)}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`${p.archivedAt ? "Restore" : "Archive"} ${p.code}`} onClick={() => void archive(p)}>{p.archivedAt ? <ArchiveRestore /> : <Archive />}</Button></span>}</div>
              </Card>
            ))}</div>
          )}
        </TabPanel>
        <TabPanel value="classes">
          <div className="mb-4 grid max-w-xl gap-2 sm:grid-cols-2"><Select label="Generation" clearable placeholder="All generations" options={generationOptions} value={generationId} onChange={(v) => set({ generationId: v })} /><Select label="Program" clearable placeholder="All programs" options={programOptions} value={programId} onChange={(v) => set({ programId: v })} /></div>
          <Card>{classes.error ? <ErrorState message={classes.error.message} /> : !classes.data ? <div className="p-4"><Skeleton className="h-64" /></div> : !classes.data.length ? <EmptyState icon={School} title="No classes found" action={manage && <Button onClick={() => setNewClass(true)}>Create class</Button>}>Classes belong to one generation, study year and program.</EmptyState> : <DataTable columns={columns} rows={classes.data} rowKey={(c) => c.id} card={(c) => <Link href={`/classes/${c.id}`} className="block"><span className="font-medium">{c.program.code} {c.name}</span><span className="block text-[13px] text-muted-foreground">{c.generationYear.generation.name} · Year {c.generationYear.yearLevel} · {c._count.enrollments} students{c.room && ` · Room ${c.room}`}</span></Link>} />}</Card>
        </TabPanel>
      </Tabs>
      {newClass && <ClassFormDialog onClose={() => setNewClass(false)} />}
      {edit && <FormDialog open onOpenChange={() => setEdit(null)} title={edit === true ? "Create program" : `Edit ${edit.code}`} schema={programSchema} submitLabel="Save" success="Program saved" initial={edit === true ? { code: "", name: "", nameKm: "", description: "" } : { code: edit.code, name: edit.name, nameKm: edit.nameKm ?? "", description: edit.description ?? "" }}
        fields={[{ name: "code", label: "Code", required: true, placeholder: "WEP" }, { name: "name", label: "Name", required: true, placeholder: "Web Programming" }, { name: "nameKm", label: "Name (Khmer)", lang: "km", wide: true }, { name: "description", label: "Description", type: "textarea", wide: true }]}
        onSubmit={(body) => api(edit === true ? "/programs" : `/programs/${edit.id}`, { method: edit === true ? "POST" : "PUT", body })} />}
    </>
  );
}

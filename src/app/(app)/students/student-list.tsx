"use client";
import { ArchiveRestore, Archive, MoreHorizontal, Pencil, Plus, Search, Upload, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, DataTable, ExportMenu, PageHeader, Pagination, StatusBadge, StudentName, type TableColumn } from "@/components/common";
import { FilterBar, useFilters } from "@/components/filter-bar";
import { useSession } from "@/components/session";
import { BulkClassDialog, StatusDialog } from "@/components/student-dialogs";
import { Button, Card, Checkbox, EmptyState, ErrorState, Input, Skeleton } from "@/components/ui/core";
import { Menu, MenuContent, MenuItem, MenuTrigger, useConfirm } from "@/components/ui/overlay";
import { useAction, useApi } from "@/hooks/use-data";
import { api, type Json } from "@/lib/api";
import { GENDER } from "@/lib/labels";
import { ageFrom } from "@/lib/utils";
import type { StudentListItem } from "@/server/services/students";

type Row = Json<StudentListItem>;
export function StudentList() {
  const { can } = useSession(), { get, set, qs, values } = useFilters(), confirm = useConfirm(), { run } = useAction();
  const page = Number(get("page")) || 1, sort = get("sort") || "code:desc", archived = get("archived") === "true";
  const { data, error, isPending, isPlaceholderData, refetch } = useApi<{ total: number; items: StudentListItem[]; pageSize: number }>(`/students${qs({ page, sort, pageSize: 20 })}`);
  const [chosen, setChosen] = useState<Map<string, Row>>(new Map()), [dialog, setDialog] = useState<"status" | "class" | null>(null), [text, setText] = useState(get("q"));
  const urlQ = get("q");
  useEffect(() => { setText(urlQ); }, [urlQ]);
  useEffect(() => { if (text === urlQ) return; const t = setTimeout(() => set({ q: text.trim() || null }), 300); return () => clearTimeout(t); }, [text, urlQ, set]);
  const items = data?.items ?? [], ids = [...chosen.keys()];
  const allOnPage = items.length > 0 && items.every((s) => chosen.has(s.id));
  const bulk = can("students.edit", "enrollment.manage", "students.archive", "data.export");
  const toggle = (rows: Row[], on: boolean) => setChosen((m) => { const n = new Map(m); for (const r of rows) if (on) n.set(r.id, r); else n.delete(r.id); return n; });
  const archive = async (list: Row[], restore: boolean) => {
    const what = list.length === 1 ? list[0].studentCode : `${list.length} students`;
    if (await confirm({ title: `${restore ? "Restore" : "Archive"} ${what}?`, description: restore ? "They will appear in lists and statistics again." : "Archived students leave lists and statistics. Their records and history are kept, and you can restore them.", confirmLabel: restore ? "Restore" : "Archive", danger: !restore }))
      if (await run(() => api("/students/bulk", { body: { action: restore ? "restore" : "archive", ids: list.map((s) => s.id) } }), restore ? "Students restored" : "Students archived")) setChosen(new Map());
  };
  const menu = (s: Row) => (can("students.edit", "students.archive") ? (
    <Menu><MenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${s.studentCode}`}><MoreHorizontal /></Button></MenuTrigger>
      <MenuContent>{can("students.edit") && <MenuItem asChild><Link href={`/students/${s.id}/edit`}><Pencil />Edit</Link></MenuItem>}{can("students.archive") && <MenuItem onSelect={() => void archive([s], archived)} danger={!archived}>{archived ? <ArchiveRestore /> : <Archive />}{archived ? "Restore" : "Archive"}</MenuItem>}</MenuContent></Menu>
  ) : null);
  const check = (s: Row) => bulk && <label className="flex size-8 items-center justify-center"><Checkbox aria-label={`Select ${s.studentCode}`} checked={chosen.has(s.id)} onChange={(e) => toggle([s], e.target.checked)} /></label>;
  const cls = (s: Row) => { const c = s.enrollments[0]?.class; return c ? `${c.name} · Y${c.generationYear.yearLevel}` : "–"; };
  const columns: TableColumn<Row>[] = [
    ...(bulk ? [{ key: "check", label: <Checkbox aria-label="Select all on this page" checked={allOnPage} onChange={(e) => toggle(items, e.target.checked)} className="mx-2" />, cell: check, className: "w-10 !pr-0" }] : []),
    { key: "name", label: "Student", sort: "name", cell: (s) => <span className="flex items-center gap-3"><Avatar id={s.id} student={s} hasPhoto={s.hasPhoto} /><StudentName student={s} href={`/students/${s.id}`} /></span> },
    { key: "code", label: "Code", sort: "code", cell: (s) => <span className="whitespace-nowrap">{s.studentCode}</span> },
    { key: "gender", label: "Gender", className: "hidden min-[1340px]:table-cell", cell: (s) => (s.gender ? GENDER[s.gender] : "–") },
    { key: "age", label: "Age", sort: "dob", numeric: true, cell: (s) => ageFrom(s.dateOfBirth) ?? "–" },
    { key: "generation", label: "Generation", sort: "generation", cell: (s) => s.generation.graduationYear },
    { key: "program", label: "Program", cell: (s) => s.program?.code ?? "–" },
    { key: "class", label: "Class", cell: cls, className: "whitespace-nowrap" },
    { key: "province", label: "Province", cell: (s) => s.addresses[0]?.province?.nameEn ?? "–", className: "whitespace-nowrap" },
    { key: "status", label: "Status", sort: "status", cell: (s) => <StatusBadge status={s.status} /> },
    { key: "menu", label: <span className="sr-only">Actions</span>, cell: menu, className: "w-12" },
  ];
  const filtered = Object.values(values).some(Boolean);
  return (
    <>
      <PageHeader title="Students" description={data ? `${data.total.toLocaleString("en-US")} ${archived ? "archived " : ""}${data.total === 1 ? "student" : "students"}` : undefined}
        actions={<>{can("data.export") && <ExportMenu path={`/students/export${qs({ sort })}`} />}{can("data.import") && <Button asChild variant="outline"><Link href="/import-export"><Upload />Import</Link></Button>}{can("students.create") && <Button asChild><Link href="/students/new"><Plus />Register student</Link></Button>}</>} />
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-72 md:max-w-md"><Search className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-muted-foreground" aria-hidden /><Input type="search" aria-label="Search students" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name in Khmer or English, code, phone, email…" className="pl-9" /></div>
        {can("students.archive") && <Button variant={archived ? "primary" : "ghost"} aria-pressed={archived} onClick={() => { setChosen(new Map()); set({ archived: archived ? null : "true" }); }}><Archive />Archived</Button>}
      </div>
      <FilterBar hide={["archived"]} />
      {chosen.size > 0 && (
        <div className="sticky top-16 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary bg-primary-soft px-3 py-2" role="region" aria-label="Bulk actions">
          <span className="mr-auto font-medium">{chosen.size} selected</span>
          {!archived && can("students.edit") && <Button size="sm" variant="outline" onClick={() => setDialog("status")}>Change status</Button>}
          {!archived && can("enrollment.manage") && <Button size="sm" variant="outline" onClick={() => setDialog("class")}>Assign class</Button>}
          {can("data.export") && <ExportMenu path={`/students/export?ids=${ids.join(",")}${archived ? "&archived=true" : ""}`} label="Export" />}
          {can("students.archive") && <Button size="sm" variant="outline" onClick={() => void archive([...chosen.values()], archived)}>{archived ? "Restore" : "Archive"}</Button>}
          <Button size="sm" variant="ghost" onClick={() => setChosen(new Map())}>Clear</Button>
        </div>
      )}
      <Card className={isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}>
        {error ? <ErrorState message={error.message} retry={() => void refetch()} /> : isPending ? <div className="grid gap-2 p-4" aria-busy>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-11" />)}</div> : !items.length ? (
          <EmptyState icon={Users} title={filtered ? "No students match" : "No students yet"} action={!filtered && can("students.create") && <Button asChild><Link href="/students/new">Register a student</Link></Button>}>{filtered ? "Check the spelling, or remove a filter." : "Register students one by one, or import a whole generation from Excel."}</EmptyState>
        ) : (
          <>
            <DataTable columns={columns} rows={items} rowKey={(s) => s.id} sort={sort} onSort={(s) => set({ sort: s })} card={(s) => (
              <div className="flex items-center gap-3">
                {check(s)}<Avatar id={s.id} student={s} hasPhoto={s.hasPhoto} className="size-11" />
                <Link href={`/students/${s.id}`} className="min-w-0 flex-1"><StudentName student={s} code={s.studentCode} /><span className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground"><StatusBadge status={s.status} />{[s.program?.code, s.addresses[0]?.province?.nameEn].filter(Boolean).join(" · ")}</span></Link>
                {menu(s)}
              </div>
            )} />
            <div className="border-t"><Pagination page={page} pageSize={data.pageSize} total={data.total} onPage={(p) => set({ page: String(p) }, true)} /></div>
          </>
        )}
      </Card>
      {dialog === "status" && <StatusDialog ids={ids} onClose={(done) => { setDialog(null); if (done) setChosen(new Map()); }} />}
      {dialog === "class" && <BulkClassDialog students={[...chosen.values()]} onClose={(done) => { setDialog(null); if (done) setChosen(new Map()); }} />}
    </>
  );
}

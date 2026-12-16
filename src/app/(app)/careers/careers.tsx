"use client";
import { BriefcaseBusiness, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { EmploymentDialog, InternshipDialog } from "@/components/career-dialogs";
import { DataTable, PageHeader, Pagination, StudentName, type TableColumn } from "@/components/common";
import { FilterBar, useFilters } from "@/components/filter-bar";
import { useSession } from "@/components/session";
import { FilterSelect } from "@/components/ui/combobox";
import { Badge, Button, Card, Checkbox, EmptyState, ErrorState, Skeleton } from "@/components/ui/core";
import { Tab, TabPanel, Tabs, TabsList } from "@/components/ui/overlay";
import { useApi } from "@/hooks/use-data";
import type { Json } from "@/lib/api";
import { EMPLOYED_STATUSES, EMPLOYMENT, options } from "@/lib/labels";
import { fmtDate } from "@/lib/utils";
import type { EmploymentRow, InternshipRow } from "@/server/services/careers";

type Job = Json<EmploymentRow>;
type Internship = Json<InternshipRow>;
type Page<T> = { total: number; items: T[]; pageSize: number };
const outcome = (s: Job["status"]) => <Badge tone={(EMPLOYED_STATUSES as readonly string[]).includes(s) ? "green" : s === "LOOKING" ? "orange" : "neutral"}>{EMPLOYMENT[s]}</Badge>;
const small = "mt-1 block text-[13px] text-muted-foreground";
const link = (r: Job | Internship) => `/students/${r.studentId}?tab=careers`;

const who = <T extends Job | Internship>(): TableColumn<T>[] => [
  { key: "student", label: "Student", cell: (r) => <StudentName student={r.student} code={r.student.studentCode} href={link(r)} /> },
  { key: "generation", label: "Generation", cell: (r) => <span className="whitespace-nowrap">{r.student.generation.name}</span> },
  { key: "program", label: "Program", cell: (r) => r.student.program?.code ?? "–" },
];

export function Careers() {
  const { can } = useSession(), { get, set, qs } = useFilters();
  const page = Number(get("page")) || 1, isJobs = get("tab") !== "internships", manage = can("careers.manage");
  const jobs = useApi<Page<EmploymentRow>>(isJobs ? `/employment${qs({ page })}` : null), internships = useApi<Page<InternshipRow>>(isJobs ? null : `/internships${qs({ page, current: get("current") })}`);
  const [job, setJob] = useState<Job | true | null>(null), [internship, setInternship] = useState<Internship | true | null>(null);

  const edit = <T,>(open: (r: T) => void): TableColumn<T>[] => (manage ? [{ key: "edit", label: <span className="sr-only">Actions</span>, className: "w-12", cell: (r) => <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => open(r)}><Pencil /></Button> }] : []);
  const jobColumns: TableColumn<Job>[] = [
    ...who<Job>(), { key: "status", label: "Outcome", cell: (r) => outcome(r.status) }, { key: "company", label: "Company", cell: (r) => r.company ?? "–" }, { key: "position", label: "Position", cell: (r) => r.position ?? "–" }, { key: "start", label: "Since", cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.startDate)}</span> },
    ...(can("employment.view_salary") ? [{ key: "salary", label: "Salary (USD)", numeric: true, cell: (r: Job) => (r.salary ? `$${Number(r.salary)}` : "–") }] : []), ...edit<Job>(setJob),
  ];
  const internshipColumns: TableColumn<Internship>[] = [
    ...who<Internship>(), { key: "company", label: "Company", cell: (r) => r.company }, { key: "position", label: "Position", cell: (r) => r.position ?? "–" }, { key: "dates", label: "Dates", cell: (r) => `${fmtDate(r.startDate)} – ${fmtDate(r.endDate)}` }, ...edit<Internship>(setInternship),
  ];
  const active = isJobs ? jobs : internships;
  const card = (table: ReactNode) => (
    <Card>
      {active.error ? <ErrorState message={active.error.message} retry={() => void active.refetch()} /> : !active.data ? <div className="p-4"><Skeleton className="h-72" /></div> : !active.data.items.length ? (
        <EmptyState icon={BriefcaseBusiness} title="Nothing recorded">{isJobs ? "Record what graduates do after they leave to follow employment rates." : "Add internships here or on a student's profile."}</EmptyState>
      ) : <>{table}<div className="border-t"><Pagination page={page} pageSize={active.data.pageSize} total={active.data.total} onPage={(p) => set({ page: String(p) }, true)} /></div></>}
    </Card>
  );
  return (
    <>
      <PageHeader title="Careers" description="Internships and graduate outcomes." actions={
        <>
          {can("reports.view") && <Button asChild variant="outline"><Link href={`/reports?report=${isJobs ? "employment" : "internship"}`}>Open report</Link></Button>}
          {manage && <Button onClick={() => (isJobs ? setJob(true) : setInternship(true))}><Plus />{isJobs ? "Record outcome" : "Add internship"}</Button>}
        </>
      } />
      <Tabs value={isJobs ? "employment" : "internships"} onValueChange={(v) => set({ tab: v, current: null, employment: null })}>
        <TabsList><Tab value="employment">Employment</Tab><Tab value="internships">Internships</Tab></TabsList>
        <div className="pt-4"><FilterBar hide={["status", "gender"]} /></div>
        <TabPanel value="employment" className="pt-0">
          <div className="mb-4 w-fit"><FilterSelect label="Outcome" options={options(EMPLOYMENT)} value={get("employment")} onChange={(v) => set({ employment: v })} /></div>
          {card(<DataTable columns={jobColumns} rows={jobs.data?.items ?? []} rowKey={(r) => r.id} card={(r) => (
            <div className="flex items-start justify-between gap-2"><div><StudentName student={r.student} code={r.student.studentCode} href={link(r)} /><span className={small}>{[r.position, r.company].filter(Boolean).join(" at ")}</span></div>{outcome(r.status)}</div>
          )} />)}
        </TabPanel>
        <TabPanel value="internships" className="pt-0">
          <label className="mb-4 flex w-fit items-center gap-2"><Checkbox checked={get("current") === "true"} onChange={(e) => set({ current: e.target.checked ? "true" : null })} />In progress now</label>
          {card(<DataTable columns={internshipColumns} rows={internships.data?.items ?? []} rowKey={(r) => r.id} card={(r) => (
            <div><StudentName student={r.student} code={r.student.studentCode} href={link(r)} /><span className={small}>{[r.position, r.company].filter(Boolean).join(" at ")} · {fmtDate(r.startDate)} – {fmtDate(r.endDate)}</span></div>
          )} />)}
        </TabPanel>
      </Tabs>
      {job && <EmploymentDialog studentId={job === true ? null : job.studentId} row={job === true ? undefined : job} onClose={() => setJob(null)} />}
      {internship && <InternshipDialog studentId={internship === true ? null : internship.studentId} row={internship === true ? undefined : internship} onClose={() => setInternship(null)} />}
    </>
  );
}

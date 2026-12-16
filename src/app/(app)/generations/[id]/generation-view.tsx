"use client";
import { Pencil, Plus, School, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChartCard, COLORS, GenderDonut, RowChart, type Series } from "@/components/charts";
import { ClassFormDialog } from "@/components/class-dialog";
import { Details, PageHeader } from "@/components/common";
import { GenerationDialog } from "@/components/generation-dialog";
import { useSession } from "@/components/session";
import { Select } from "@/components/ui/combobox";
import { Badge, Button, Card, CardHeader, ErrorState, Skeleton } from "@/components/ui/core";
import { useConfirm } from "@/components/ui/overlay";
import { useAction, useApi } from "@/hooks/use-data";
import { useAcademicYears } from "@/hooks/use-reference";
import { api } from "@/lib/api";
import { GENERATION_STATUS } from "@/lib/labels";
import { percent } from "@/lib/utils";
import type { GenerationDetail } from "@/server/services/academics";
import type { Overview } from "@/server/services/analytics";
import { GENERATION_TONE } from "../generations";

const total: Series[] = [{ key: "total", label: "Students", color: COLORS.blue }];
export function GenerationView({ id }: { id: string }) {
  const router = useRouter(), { can } = useSession(), confirm = useConfirm(), { run } = useAction();
  const { data: g, error, refetch } = useApi<GenerationDetail>(`/generations/${id}`), stats = useApi<Overview>(can("dashboard.view") ? `/analytics/overview?generationId=${id}` : null).data, years = useAcademicYears().data ?? [];
  const [dialog, setDialog] = useState<"edit" | "class" | null>(null), manage = can("generations.manage");
  if (error) return <Card><ErrorState message={error.message} retry={() => void refetch()} /></Card>;
  if (!g) return <Skeleton className="h-96" />;
  const remove = async () => { if (await confirm({ title: `Delete ${g.name}?`, description: "Only an empty generation can be deleted.", confirmLabel: "Delete", danger: true }) && (await run(() => api(`/generations/${id}`, { method: "DELETE" }), "Generation deleted"))) router.push("/generations"); };
  const open = (d: { filter: Record<string, string> }) => router.push(`/students?${new URLSearchParams({ generationId: id, ...d.filter })}`);
  return (
    <>
      <PageHeader crumbs={[{ label: "Generations", href: "/generations" }, { label: g.name }]} title={<span className="flex items-center gap-3">{g.name}<Badge tone={GENERATION_TONE[g.status]}>{GENERATION_STATUS[g.status]}</Badge></span>}
        actions={<><Button asChild variant="outline"><Link href={`/students?generationId=${id}`}>View students</Link></Button>{manage && g.total === 0 && <Button variant="outline" onClick={() => void remove()}><Trash2 />Delete</Button>}{manage && <Button variant="outline" onClick={() => setDialog("edit")}><Pencil />Edit</Button>}{can("students.create") && <Button asChild><Link href={`/students/new?generationId=${id}`}><Plus />Register student</Link></Button>}</>} />
      <Card className="mb-4 p-4 md:p-5"><Details className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" items={[["Students", g.total], ["Male", `${g.male} (${percent(g.male, g.total)}%)`], ["Female", `${g.female} (${percent(g.female, g.total)}%)`], ["Studying", g.active], ["Graduated", `${g.graduated} (${percent(g.graduated, g.total)}%)`], ["Dropped out", g.droppedOut], ["Study years", `${g.intakeYear} – ${g.graduationYear}`], ["Grading scheme", g.gradingScheme?.name ?? "School default"], ...(g.notes ? [["Notes", g.notes] as [string, string]] : [])]} /></Card>
      {stats && g.total > 0 && <div className="mb-4 grid gap-4 lg:grid-cols-3"><ChartCard title="Gender" data={stats.byGender} series={total} onSelect={open}><GenderDonut data={stats.byGender} onSelect={open} /></ChartCard><ChartCard title="Programs" data={stats.byProgram} series={total} onSelect={open}><RowChart data={stats.byProgram} series={total} onSelect={open} /></ChartCard><ChartCard title="Status" data={stats.byStatus} series={total} onSelect={open}><RowChart data={stats.byStatus} series={total} onSelect={open} /></ChartCard></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        {g.years.map((y) => (
          <Card key={y.id}>
            <CardHeader title={`Year ${y.yearLevel}`} description={manage ? undefined : `Academic year ${y.academicYear.name}`} actions={manage && <label className="flex items-center gap-2 text-[13px] text-muted-foreground">Academic year<span className="w-32"><Select label="Academic year" options={years.map((a) => ({ value: a.id, label: a.name }))} value={y.academicYearId} onChange={(academicYearId) => void run(() => api(`/generation-years/${y.id}`, { method: "PUT", body: { academicYearId } }), "Academic year updated")} /></span></label>} />
            {y.classes.length ? <ul className="divide-y border-t">{y.classes.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5 md:px-5"><span><Link href={`/classes/${c.id}`} className="font-medium hover:underline">{c.program.code} {c.name}</Link><span className="block text-[13px] text-muted-foreground">{c.room ? `Room ${c.room}` : "No room"}{c.archivedAt && " · Archived"}</span></span><span className="text-muted-foreground tabular-nums">{c._count.enrollments}{c.capacity ? ` of ${c.capacity}` : ""} students</span></li>)}</ul> : <p className="flex items-center gap-2 border-t px-5 py-6 text-muted-foreground"><School className="size-4" aria-hidden />No classes for this year yet.</p>}
          </Card>
        ))}
      </div>
      {can("programs.manage") && <Button variant="outline" className="mt-4" onClick={() => setDialog("class")}><Plus />Create class</Button>}
      {dialog === "edit" && <GenerationDialog row={g} onClose={() => setDialog(null)} />}
      {dialog === "class" && <ClassFormDialog generationId={id} onClose={() => setDialog(null)} />}
    </>
  );
}

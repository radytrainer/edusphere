"use client";
import { Pencil, Trash2, UserCog, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClassFormDialog } from "@/components/class-dialog";
import { DataTable, Details, PageHeader, StatusBadge, StudentName, type TableColumn } from "@/components/common";
import { useSession } from "@/components/session";
import { ClassDialog } from "@/components/student-dialogs";
import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorState, Skeleton } from "@/components/ui/core";
import { Dialog, useConfirm } from "@/components/ui/overlay";
import { useAction, useApi } from "@/hooks/use-data";
import { api, type Json } from "@/lib/api";
import { GENDER } from "@/lib/labels";
import { ageFrom, fmtDate, percent } from "@/lib/utils";
import type { ClassDetail } from "@/server/services/academics";

type E = Json<ClassDetail>["enrollments"][number];
export function ClassView({ id }: { id: string }) {
  const router = useRouter(), { can } = useSession(), confirm = useConfirm(), { run } = useAction(), manage = can("programs.manage");
  const { data: c, error, refetch } = useApi<ClassDetail>(`/classes/${id}`);
  const [dialog, setDialog] = useState<"edit" | "staff" | "move" | null>(null), [chosen, setChosen] = useState<string[]>([]);
  if (error) return <Card><ErrorState message={error.message} retry={() => void refetch()} /></Card>;
  if (!c) return <Skeleton className="h-96" />;
  const members = c.enrollments.filter((e) => e.status === "ACTIVE" || e.status === "COMPLETED"), past = c.enrollments.filter((e) => !members.includes(e));
  const male = members.filter((e) => e.student.gender === "MALE").length, female = members.filter((e) => e.student.gender === "FEMALE").length, active = members.filter((e) => e.status === "ACTIVE");
  const g = c.generationYear.generation, move = can("enrollment.manage") && active.length > 0;
  const remove = async () => {
    if (!(await confirm({ title: `Remove ${c.program.code} ${c.name}?`, description: "A class with past students is archived and its history kept. An unused class is deleted.", confirmLabel: "Remove", danger: true }))) return;
    if (await run(() => api(`/classes/${id}`, { method: "DELETE" }), "Class removed")) router.push("/programs?tab=classes");
  };
  const toggle = (ids: string[], on: boolean) => setChosen((v) => (on ? [...new Set([...v, ...ids])] : v.filter((x) => !ids.includes(x))));
  const columns: TableColumn<E>[] = [
    ...(move ? [{ key: "check", label: <Checkbox aria-label="Select all current students" checked={chosen.length > 0 && chosen.length === active.length} onChange={(e) => toggle(active.map((a) => a.studentId), e.target.checked)} />, cell: (e: E) => e.status === "ACTIVE" && <Checkbox aria-label={`Select ${e.student.studentCode}`} checked={chosen.includes(e.studentId)} onChange={(ev) => toggle([e.studentId], ev.target.checked)} />, className: "w-10" }] : []),
    { key: "name", label: "Student", cell: (e) => <StudentName student={e.student} code={e.student.studentCode} href={`/students/${e.studentId}`} /> }, { key: "gender", label: "Gender", cell: (e) => (e.student.gender ? GENDER[e.student.gender] : "–") },
    { key: "age", label: "Age", numeric: true, cell: (e) => ageFrom(e.student.dateOfBirth) ?? "–" }, { key: "since", label: "In class", cell: (e) => `${fmtDate(e.startDate)} – ${e.endDate ? fmtDate(e.endDate) : "now"}` }, { key: "status", label: "Student status", cell: (e) => <StatusBadge status={e.student.status} /> },
  ];
  const card = (e: E) => <div className="flex items-center justify-between gap-3"><span className="flex min-w-0 items-center gap-3">{move && e.status === "ACTIVE" && <Checkbox aria-label={`Select ${e.student.studentCode}`} checked={chosen.includes(e.studentId)} onChange={(ev) => toggle([e.studentId], ev.target.checked)} />}<StudentName student={e.student} code={e.student.studentCode} href={`/students/${e.studentId}`} /></span><StatusBadge status={e.student.status} /></div>;
  return (
    <>
      <PageHeader crumbs={[{ label: "Programs & classes", href: "/programs?tab=classes" }, { label: g.name, href: `/generations/${g.id}` }, { label: `${c.program.code} ${c.name}` }]} title={<span className="flex items-center gap-3">{c.program.code} {c.name}{c.archivedAt && <Badge>Archived</Badge>}</span>} description={`${g.name}, Year ${c.generationYear.yearLevel}, academic year ${c.generationYear.academicYear.name}`}
        actions={manage && <><Button variant="outline" onClick={() => setDialog("staff")}><UserCog />Teachers</Button>{!c.archivedAt && <Button variant="outline" onClick={() => void remove()}><Trash2 />Remove</Button>}<Button variant="outline" onClick={() => setDialog("edit")}><Pencil />Edit</Button></>} />
      <Card className="mb-4 p-4 md:p-5"><Details className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" items={[["Students", `${members.length}${c.capacity ? ` of ${c.capacity}` : ""}`], ["Male", `${male} (${percent(male, members.length)}%)`], ["Female", `${female} (${percent(female, members.length)}%)`], ["Currently enrolled", active.length], ["Room", c.room], ["Teachers", c.staff.map((s) => s.user.name).join(", ")]]} /></Card>
      <Card><CardHeader title="Students" actions={move && <Button size="sm" variant="outline" disabled={!chosen.length} onClick={() => setDialog("move")}>Move {chosen.length || ""} to another class</Button>} />
        {members.length ? <DataTable columns={columns} rows={members} rowKey={(e) => e.id} card={card} /> : <div className="border-t"><EmptyState icon={Users} title="No students in this class">Select students in the student list, then choose “Assign class”.</EmptyState></div>}</Card>
      {past.length > 0 && <Card className="mt-4"><CardHeader title="Left this class" description="Transferred or withdrawn during the year" /><DataTable columns={columns.filter((x) => x.key !== "check")} rows={past} rowKey={(e) => e.id} card={card} /></Card>}
      {dialog === "edit" && <ClassFormDialog row={c} onClose={() => setDialog(null)} />}
      {dialog === "staff" && <StaffDialog id={id} current={c.staff.map((s) => s.userId)} onClose={() => setDialog(null)} />}
      {dialog === "move" && <ClassDialog ids={chosen} generationId={g.id} onClose={(done) => { setDialog(null); if (done) setChosen([]); }} />}
    </>
  );
}
function StaffDialog({ id, current, onClose }: { id: string; current: string[]; onClose: () => void }) {
  const { data } = useApi<{ id: string; name: string; role: { name: string } }[]>(`/classes/${id}/staff`), [ids, setIds] = useState(current), { run, pending } = useAction();
  return (
    <Dialog open onOpenChange={onClose} title="Teachers" description="Academic staff see only the students of classes they are assigned to.">
      <div className="grid gap-1">{data?.map((u) => <label key={u.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted"><Checkbox checked={ids.includes(u.id)} onChange={(e) => setIds(e.target.checked ? [...ids, u.id] : ids.filter((x) => x !== u.id))} /><span className="flex-1 font-medium">{u.name}</span><span className="text-[13px] text-muted-foreground">{u.role.name}</span></label>)}</div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={pending} onClick={async () => { if (await run(() => api(`/classes/${id}/staff`, { method: "PUT", body: { userIds: ids } }), "Teachers updated")) onClose(); }}>Save</Button></div>
    </Dialog>
  );
}

"use client";
import { Archive, ArchiveRestore, Camera, Download, FileText, Mail, MapPin, MoreHorizontal, Pencil, Phone, Plus, RefreshCw, School, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { EmploymentDialog, InternshipDialog } from "@/components/career-dialogs";
import { Avatar, Details, PageHeader, StatusBadge } from "@/components/common";
import { useSession } from "@/components/session";
import { ClassDialog, StatusDialog } from "@/components/student-dialogs";
import { Select } from "@/components/ui/combobox";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Skeleton } from "@/components/ui/core";
import { Menu, MenuContent, MenuItem, MenuTrigger, Tab, TabPanel, Tabs, TabsList, useConfirm } from "@/components/ui/overlay";
import { useAction, useApi, useUrlState } from "@/hooks/use-data";
import { api, downloadFile, type Json } from "@/lib/api";
import { changeLines } from "@/lib/changes";
import { DOCUMENT_CATEGORIES, EDUCATION, EMPLOYMENT, GENDER, MARITAL, RESIDENCE, STATUS } from "@/lib/labels";
import { ageFrom, displayName, fmtDate, fmtDateTime, nameEn, nameKm } from "@/lib/utils";
import type { Transcript } from "@/server/services/results";
import type { StudentDetail, studentActivity } from "@/server/services/students";

type Student = Json<StudentDetail>;
const ENROLLMENT = { ACTIVE: ["Current", "blue"], COMPLETED: ["Completed", "green"], TRANSFERRED: ["Transferred", "neutral"], WITHDRAWN: ["Left", "orange"] } as const;

function Section({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return <Card><CardHeader title={title} actions={actions} /><div className="border-t p-4 md:p-5">{children}</div></Card>;
}
const place = (a: Student["addresses"][number] | undefined): ReactNode => {
  if (!a) return null;
  const parts = [a.village, a.commune, a.district, a.province].filter((p) => p !== null);
  return <>{[a.addressLine, ...parts.map((p) => p.nameEn)].filter(Boolean).join(", ")}{parts.length > 0 && <span lang="km" className="block font-normal text-muted-foreground">{parts.map((p) => p.nameKm).join(" ")}</span>}</>;
};

export function StudentProfile({ id }: { id: string }) {
  const { data: s, error, refetch } = useApi<StudentDetail>(`/students/${id}`);
  const { can } = useSession(), { get, set } = useUrlState(), confirm = useConfirm(), { run, pending } = useAction();
  const [dialog, setDialog] = useState<"status" | "class" | null>(null), photo = useRef<HTMLInputElement>(null);
  if (error) return <Card><ErrorState message={error.message} retry={() => void refetch()} /></Card>;
  if (!s) return <div className="grid gap-4" aria-busy><Skeleton className="h-40" /><Skeleton className="h-80" /></div>;
  const home = s.addresses.find((a) => a.type === "PERMANENT"), current = s.enrollments.find((e) => e.status === "ACTIVE"), edit = can("students.edit") && !s.archivedAt, age = ageFrom(s.dateOfBirth);
  const tabs = [["overview", "Overview"], ["personal", "Personal"], ...(can("students.view_family") ? [["family", "Family"]] : []), ["education", "Education"], ["history", "Academic history"], ...(can("results.view") ? [["results", "Results"]] : []), ...(can("careers.view") ? [["careers", "Internship & employment"]] : []), ...(can("students.view_documents") ? [["documents", "Documents"]] : []), ["activity", "Activity"]];
  const tab = tabs.some(([k]) => k === get("tab")) ? get("tab") : "overview";
  const upload = (file: File | undefined) => { if (!file) return; const body = new FormData(); body.set("file", file); void run(() => api(`/students/${id}/photo`, { body }), "Photo updated"); };
  const archive = async () => {
    if (await confirm({ title: `${s.archivedAt ? "Restore" : "Archive"} ${displayName(s)}?`, description: s.archivedAt ? "The student will appear in lists and statistics again." : "The student leaves lists and statistics. All records are kept, and you can restore them later.", confirmLabel: s.archivedAt ? "Restore" : "Archive", danger: !s.archivedAt }))
      void run(() => api(`/students/${id}/archive`, { method: s.archivedAt ? "DELETE" : "POST" }), s.archivedAt ? "Student restored" : "Student archived");
  };
  return (
    <>
      <PageHeader crumbs={[{ label: "Students", href: "/students" }, { label: s.studentCode }]} title="Student profile" actions={
        <>
          {edit && <Button variant="outline" onClick={() => setDialog("status")}><RefreshCw />Change status</Button>}
          {edit && <Button asChild><Link href={`/students/${id}/edit`}><Pencil />Edit</Link></Button>}
          {(can("enrollment.manage", "students.archive", "results.view") || edit) && (
            <Menu><MenuTrigger asChild><Button variant="outline" size="icon" aria-label="More actions"><MoreHorizontal /></Button></MenuTrigger><MenuContent>
              {can("enrollment.manage") && !s.archivedAt && <MenuItem onSelect={() => setDialog("class")}><School />{current ? "Transfer class" : "Assign class"}</MenuItem>}
              {can("results.view") && <MenuItem onSelect={() => void run(() => downloadFile(`/students/${id}/transcript?format=pdf`), "Transcript ready")}><Download />Transcript (PDF)</MenuItem>}
              {edit && s.hasPhoto && <MenuItem onSelect={() => void run(() => api(`/students/${id}/photo`, { method: "DELETE" }), "Photo removed")}><Trash2 />Remove photo</MenuItem>}
              {can("students.archive") && <MenuItem danger={!s.archivedAt} onSelect={() => void archive()}>{s.archivedAt ? <ArchiveRestore /> : <Archive />}{s.archivedAt ? "Restore student" : "Archive student"}</MenuItem>}
            </MenuContent></Menu>
          )}
        </>
      } />
      {s.archivedAt && <p className="mb-4 rounded-lg bg-warning-soft px-4 py-2.5 text-warning">This student is archived and not counted in statistics.</p>}
      <Card className="mb-4 flex flex-col gap-5 p-4 sm:flex-row sm:items-center md:p-6">
        <div className="relative w-fit">
          <Avatar id={s.id} student={s} hasPhoto={s.hasPhoto} version={s.updatedAt} className="size-24 text-2xl" />
          {edit && <><input ref={photo} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /><Button variant="outline" size="icon" loading={pending} className="absolute -right-2 -bottom-1 rounded-full" aria-label="Upload photo" onClick={() => photo.current?.click()}>{!pending && <Camera />}</Button></>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h2 className="text-xl font-semibold">{nameEn(s) || <span lang="km">{nameKm(s)}</span>}</h2><StatusBadge status={s.status} />{s.isHistorical && <Badge>Historical record</Badge>}</div>
          {nameEn(s) && nameKm(s) && <p lang="km" className="text-base text-muted-foreground">{nameKm(s)}</p>}
          <p className="mt-1 text-muted-foreground">{[s.studentCode, s.generation.name, s.program?.name, current && `Class ${current.class.name}, Year ${current.class.generationYear.yearLevel}`, s.gender && GENDER[s.gender], age !== null && `${age} years old`].filter(Boolean).join(" · ")}</p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground [&_svg]:size-4">
            {home?.province && <span className="flex items-center gap-1.5"><MapPin aria-hidden />{home.province.nameEn}</span>}
            {s.phone && <a href={`tel:${s.phone}`} className="flex items-center gap-1.5 hover:text-foreground hover:underline"><Phone aria-hidden />{s.phone}</a>}
            {s.email && <a href={`mailto:${s.email}`} className="flex min-w-0 items-center gap-1.5 hover:text-foreground hover:underline"><Mail aria-hidden /><span className="truncate">{s.email}</span></a>}
          </div>
        </div>
      </Card>
      <Tabs value={tab} onValueChange={(v) => set({ tab: v })}>
        <TabsList aria-label="Student information">{tabs.map(([k, l]) => <Tab key={k} value={k}>{l}</Tab>)}</TabsList>
        <TabPanel value="overview"><div className="grid gap-4 lg:grid-cols-2">
          <Section title="Study"><Details className="lg:grid-cols-2" items={[["Generation", <Link key="g" href={`/generations/${s.generation.id}`} className="hover:underline">{s.generation.name}</Link>], ["Program", s.program?.name], ["Current class", current && <Link key="c" href={`/classes/${current.class.id}`} className="hover:underline">{current.class.program.code} {current.class.name}</Link>], ["Admission date", fmtDate(s.admissionDate)], ["Scholarship", s.scholarship], ["Admission notes", s.admissionNotes]]} /></Section>
          <Section title="Status history"><StatusHistory s={s} /></Section>
        </div></TabPanel>
        <TabPanel value="personal" className="grid gap-4">
          <Section title="Identity"><Details items={[["Name (English)", nameEn(s)], ["Name (Khmer)", <span key="k" lang="km">{nameKm(s) || "–"}</span>], ["Student code", s.studentCode], ["Gender", s.gender && GENDER[s.gender]], ["Date of birth", fmtDate(s.dateOfBirth)], ["Age", age], ["Nationality", s.nationality], ["Marital status", s.maritalStatus && MARITAL[s.maritalStatus]], ["Phone", s.phone], ["Email", s.email]]} /></Section>
          <Section title="Location"><Details items={[["Permanent home", place(home)], ["Place of birth", place(s.addresses.find((a) => a.type === "BIRTH"))], ["Current residence", place(s.addresses.find((a) => a.type === "CURRENT"))], ["Home residence type", home?.residenceType && RESIDENCE[home.residenceType]]]} /></Section>
        </TabPanel>
        {can("students.view_family") && <TabPanel value="family"><Section title="Family and emergency contact"><Details items={[["Father", s.family?.fatherName], ["Father's occupation", s.family?.fatherOccupation], ["Mother", s.family?.motherName], ["Mother's occupation", s.family?.motherOccupation], ["Guardian", s.family?.guardianName], ["Family members", s.family?.familyMembers], ["Siblings", s.family?.siblings], ["Emergency contact", s.family?.emergencyName], ["Emergency phone", s.family?.emergencyPhone], ["Relationship", s.family?.emergencyRelationship]]} /></Section></TabPanel>}
        <TabPanel value="education"><Section title="Previous education"><Details items={[["Previous school", s.previousSchool], ["Highest level", s.educationLevel && EDUCATION[s.educationLevel]], ["High school graduation", s.highSchoolYear], ["Province of study", s.previousStudyProvince?.nameEn], ["Background", s.educationBackground]]} /></Section></TabPanel>
        <TabPanel value="history" className="grid gap-4 lg:grid-cols-2">
          <Section title="Classes" actions={can("enrollment.manage") && !s.archivedAt && <Button size="sm" variant="outline" onClick={() => setDialog("class")}>{current ? "Transfer" : "Assign class"}</Button>}>
            {s.enrollments.length ? <ul className="grid gap-4">{s.enrollments.map((e) => <li key={e.id} className="flex items-start justify-between gap-3"><span><Link href={`/classes/${e.class.id}`} className="font-medium hover:underline">{e.class.program.code} {e.class.name} · Year {e.class.generationYear.yearLevel}</Link><span className="block text-[13px] text-muted-foreground">{e.class.generationYear.academicYear.name} · {fmtDate(e.startDate)} – {e.endDate ? fmtDate(e.endDate) : "now"}{e.note && ` · ${e.note}`}</span></span><Badge tone={ENROLLMENT[e.status][1]}>{ENROLLMENT[e.status][0]}</Badge></li>)}</ul> : <p className="text-muted-foreground">Not assigned to a class yet.</p>}
          </Section>
          <Section title="Status history"><StatusHistory s={s} /></Section>
        </TabPanel>
        {can("results.view") && <TabPanel value="results"><Results id={id} /></TabPanel>}
        {can("careers.view") && <TabPanel value="careers"><Careers s={s} /></TabPanel>}
        {can("students.view_documents") && <TabPanel value="documents"><Documents s={s} /></TabPanel>}
        <TabPanel value="activity"><Activity id={id} /></TabPanel>
      </Tabs>
      {dialog === "status" && <StatusDialog ids={[id]} current={s.status} onClose={() => setDialog(null)} />}
      {dialog === "class" && <ClassDialog ids={[id]} generationId={s.generation.id} onClose={() => setDialog(null)} />}
    </>
  );
}

const StatusHistory = ({ s }: { s: Student }) => (
  <ol className="grid gap-4">{s.statusHistory.map((h) => <li key={h.id} className="flex items-start justify-between gap-3"><span><span className="font-medium">{h.previousStatus ? `${STATUS[h.previousStatus]} → ${STATUS[h.newStatus]}` : STATUS[h.newStatus]}</span><span className="block text-[13px] text-muted-foreground">{[h.reason, h.changedByName && `by ${h.changedByName}`].filter(Boolean).join(" · ")}</span></span><span className="text-[13px] whitespace-nowrap text-muted-foreground">{fmtDate(h.effectiveDate)}</span></li>)}</ol>
);

function Results({ id }: { id: string }) {
  const { data, error } = useApi<Transcript>(`/students/${id}/transcript`), { run, pending } = useAction();
  if (error) return <Card><ErrorState message={error.message} /></Card>;
  if (!data) return <Skeleton className="h-64" />;
  if (!data.courses.length) return <Card><EmptyState icon={FileText} title="No results yet">Scores entered on the Results page appear here.</EmptyState></Card>;
  return (
    <div className="grid gap-4">
      <Card className="flex flex-wrap items-center gap-x-10 gap-y-3 p-4 md:p-5">{([["GPA", data.gpa?.toFixed(2) ?? "–"], ["Average", data.average === null ? "–" : `${data.average}%`], ["Credits earned", data.creditsEarned]] as const).map(([k, v]) => <div key={k}><p className="text-[13px] text-muted-foreground">{k}</p><p className="text-xl font-semibold tabular-nums">{v}</p></div>)}<Button variant="outline" className="ml-auto" loading={pending} onClick={() => void run(() => downloadFile(`/students/${id}/transcript?format=pdf`), "Transcript ready")}><Download />Transcript</Button></Card>
      {[...Map.groupBy(data.courses, (c) => `Year ${c.yearLevel} · ${c.term} · ${c.academicYear}`)].map(([title, courses]) => (
        <Card key={title}><CardHeader title={title} /><ul className="divide-y border-t">{courses.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-4 px-4 py-3 md:px-5"><span className="min-w-0"><span className="font-medium">{c.name}</span><span className="block text-[13px] text-muted-foreground">{c.code} · {c.credits} credits · {c.assessments.map((a) => `${a.name} ${a.score ?? "–"}/${a.maxScore}`).join(", ")}</span></span>
            <span className="flex shrink-0 items-center gap-3 tabular-nums"><span className="font-medium">{c.percent}%</span>{c.grade ? <Badge tone={c.grade.passed ? "green" : "red"}>{c.grade.letter}</Badge> : <Badge>In progress</Badge>}</span></li>
        ))}</ul></Card>
      ))}
    </div>
  );
}

function Careers({ s }: { s: Student }) {
  const { can } = useSession(), confirm = useConfirm(), { run } = useAction(), manage = can("careers.manage") && !s.archivedAt;
  type I = Student["internships"][number]; type E = Student["employments"][number];
  const [internship, setInternship] = useState<I | true | null>(null), [job, setJob] = useState<E | true | null>(null);
  const remove = async (path: string, label: string) => { if (await confirm({ title: `Remove ${label}?`, description: "It leaves this profile and all reports.", confirmLabel: "Remove", danger: true })) void run(() => api(path, { method: "DELETE" }), "Removed"); };
  const buttons = (label: string, onEdit: () => void, path: string) => manage && <span className="flex shrink-0"><Button variant="ghost" size="icon" aria-label={`Edit ${label}`} onClick={onEdit}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Remove ${label}`} onClick={() => void remove(path, label)}><Trash2 /></Button></span>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Employment" actions={manage && <Button size="sm" variant="outline" onClick={() => setJob(true)}><Plus />Add</Button>}>
        {s.employments.length ? <ul className="grid gap-4">{s.employments.map((e) => <li key={e.id} className="flex items-start justify-between gap-3"><span className="min-w-0"><span className="font-medium">{[e.position, e.company].filter(Boolean).join(" at ") || EMPLOYMENT[e.status]}</span> {e.isCurrent && <Badge tone="blue">Current</Badge>}<span className="block text-[13px] text-muted-foreground">{[EMPLOYMENT[e.status], e.startDate && `since ${fmtDate(e.startDate)}`, e.salary && `$${Number(e.salary)} per month`].filter(Boolean).join(" · ")}</span>{e.notes && <span className="block text-[13px]">{e.notes}</span>}</span>{buttons("employment", () => setJob(e), `/employment/${e.id}`)}</li>)}</ul> : <p className="text-muted-foreground">No employment follow-up recorded.</p>}
      </Section>
      <Section title="Internships" actions={manage && <Button size="sm" variant="outline" onClick={() => setInternship(true)}><Plus />Add</Button>}>
        {s.internships.length ? <ul className="grid gap-4">{s.internships.map((i) => <li key={i.id} className="flex items-start justify-between gap-3"><span className="min-w-0"><span className="font-medium">{[i.position, i.company].filter(Boolean).join(" at ")}</span><span className="block text-[13px] text-muted-foreground">{fmtDate(i.startDate)} – {fmtDate(i.endDate)}</span>{i.notes && <span className="block text-[13px]">{i.notes}</span>}</span>{buttons("internship", () => setInternship(i), `/internships/${i.id}`)}</li>)}</ul> : <p className="text-muted-foreground">No internships recorded.</p>}
      </Section>
      {internship && <InternshipDialog studentId={s.id} row={internship === true ? undefined : internship} onClose={() => setInternship(null)} />}
      {job && <EmploymentDialog studentId={s.id} row={job === true ? undefined : job} onClose={() => setJob(null)} />}
    </div>
  );
}

function Documents({ s }: { s: Student }) {
  const { can } = useSession(), confirm = useConfirm(), { run, pending } = useAction(), input = useRef<HTMLInputElement>(null), [category, setCategory] = useState<string>("Other"), edit = can("students.edit") && !s.archivedAt;
  const upload = (file: File | undefined) => { if (!file) return; const body = new FormData(); body.set("file", file); body.set("category", category); void run(() => api(`/students/${s.id}/documents`, { body }), "Document uploaded"); };
  return (
    <Card>
      <CardHeader title="Documents" description="PDF, Word or image files up to 15 MB" actions={edit && <><span className="w-48"><Select label="Document type" options={DOCUMENT_CATEGORIES.map((c) => ({ value: c, label: c }))} value={category} onChange={setCategory} /></span><input ref={input} type="file" accept=".pdf,.docx,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /><Button loading={pending} onClick={() => input.current?.click()}>{!pending && <Upload />}Upload</Button></>} />
      {s.documents.length ? <ul className="divide-y border-t">{s.documents.map((d) => (
        <li key={d.id} className="flex items-center gap-3 px-4 py-2.5 md:px-5"><FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{d.fileName}</span><span className="text-[13px] text-muted-foreground">{d.category} · {Math.max(1, Math.round(d.size / 1024))} KB · {fmtDate(d.createdAt)}</span></span>
          <Button variant="ghost" size="icon" aria-label={`Download ${d.fileName}`} onClick={() => void run(() => downloadFile(`/students/${s.id}/documents/${d.id}`))}><Download /></Button>
          {edit && <Button variant="ghost" size="icon" aria-label={`Remove ${d.fileName}`} onClick={async () => { if (await confirm({ title: `Remove ${d.fileName}?`, confirmLabel: "Remove", danger: true })) void run(() => api(`/students/${s.id}/documents/${d.id}`, { method: "DELETE" }), "Document removed"); }}><Trash2 /></Button>}</li>
      ))}</ul> : <div className="border-t"><EmptyState icon={FileText} title="No documents yet">Add certificates, ID cards and contracts to keep them with the student.</EmptyState></div>}
    </Card>
  );
}

const ACTIONS: Record<string, string> = { create: "Registered", import: "Imported", update: "Updated", status_change: "Changed status", enroll: "Assigned to class", archive: "Archived", restore: "Restored", photo_update: "Updated photo", photo_remove: "Removed photo", document_add: "Added a document", document_archive: "Removed a document", document_download: "Downloaded a document", score_update: "Updated scores", transcript_export: "Exported transcript", internship_add: "Added internship", internship_update: "Updated internship", internship_archive: "Removed internship", employment_add: "Added employment", employment_update: "Updated employment", employment_archive: "Removed employment" };
function Activity({ id }: { id: string }) {
  const { data, error } = useApi<Awaited<ReturnType<typeof studentActivity>>>(`/students/${id}/activity`);
  if (error) return <Card><ErrorState message={error.message} /></Card>;
  if (!data) return <Skeleton className="h-48" />;
  if (!data.length) return <Card><EmptyState icon={RefreshCw} title="No activity recorded">Changes made from now on are listed here.</EmptyState></Card>;
  return <Card><ol className="divide-y">{data.map((a) => <li key={a.id} className="px-4 py-3 md:px-5"><p><span className="font-medium">{ACTIONS[a.action] ?? a.action}</span> <span className="text-muted-foreground">by {a.userName ?? "system"} · {fmtDateTime(a.createdAt)}</span></p>{changeLines(a.changes).map((l) => <p key={l} className="text-[13px] break-words text-muted-foreground">{l}</p>)}</li>)}</ol></Card>;
}

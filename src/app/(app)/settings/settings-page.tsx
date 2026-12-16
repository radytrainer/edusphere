"use client";
import { ImageUp, Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PageHeader, Pagination } from "@/components/common";
import { useSession } from "@/components/session";
import { Select } from "@/components/ui/combobox";
import { Button, Card, CardHeader, ErrorState, Input, Skeleton } from "@/components/ui/core";
import { FormDialog, SimpleForm } from "@/components/ui/form-dialog";
import { Tab, TabPanel, Tabs, TabsList, useConfirm } from "@/components/ui/overlay";
import { useAction, useApi, useUrlState } from "@/hooks/use-data";
import { api, query } from "@/lib/api";
import { changeLines } from "@/lib/changes";
import type { PermissionKey } from "@/lib/permissions";
import { locationHistorySchema, schoolSchema } from "@/lib/schemas";
import { fmtDate, fmtDateTime } from "@/lib/utils";
import type { AuditRow } from "@/server/services/admin";
import type { listHistory, searchLocations } from "@/server/services/geo";
import { Roles, UsersTab } from "./access";

const TABS: { key: string; label: string; needs: PermissionKey; view: () => ReactNode }[] = [
  { key: "school", label: "School", needs: "settings.manage", view: () => <School /> },
  { key: "users", label: "Users", needs: "users.manage", view: () => <UsersTab /> },
  { key: "roles", label: "Roles", needs: "users.manage", view: () => <Roles /> },
  { key: "geography", label: "Geography", needs: "geography.manage", view: () => <Geography /> },
  { key: "audit", label: "Audit log", needs: "audit.view", view: () => <Audit /> },
];

export function SettingsPage() {
  const { can } = useSession(), { get, set } = useUrlState(), tabs = TABS.filter((t) => can(t.needs));
  if (!tabs.length) return <Card><ErrorState message="You do not have access to settings." /></Card>;
  const tab = tabs.some((t) => t.key === get("tab")) ? get("tab") : tabs[0].key;
  return (
    <>
      <PageHeader title="Settings" />
      <Tabs value={tab} onValueChange={(v) => set({ tab: v })}>
        <TabsList>{tabs.map((t) => <Tab key={t.key} value={t.key}>{t.label}</Tab>)}</TabsList>
        {tabs.map((t) => <TabPanel key={t.key} value={t.key}>{t.view()}</TabPanel>)}
      </Tabs>
    </>
  );
}

type SchoolData = { name: string; nameKm: string | null; address: string | null; phone: string | null; email: string | null; establishedYear: number; publicPage: boolean; hasLogo: boolean; updatedAt: string };
function School() {
  const { data, error } = useApi<SchoolData>("/settings"), { run, pending } = useAction(), input = useRef<HTMLInputElement>(null);
  if (error) return <Card><ErrorState message={error.message} /></Card>;
  if (!data) return <Skeleton className="h-72" />;
  const upload = (f: File | undefined) => {
    if (!f) return;
    const body = new FormData();
    body.set("file", f);
    void run(() => api("/settings/logo", { body }), "Logo updated");
  };
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="pb-5 lg:col-span-2">
        <CardHeader title="School details" description="Shown on reports and Excel exports" />
        <div className="px-4 md:px-5">
          <SimpleForm key={data.updatedAt} schema={schoolSchema} submitLabel="Save" success="School details saved" onSubmit={(body) => api("/settings", { method: "PUT", body })}
            initial={{ name: data.name, nameKm: data.nameKm ?? "", address: data.address ?? "", phone: data.phone ?? "", email: data.email ?? "", establishedYear: data.establishedYear, publicPage: data.publicPage }}
            fields={[{ name: "name", label: "Name", required: true }, { name: "nameKm", label: "Name (Khmer)", lang: "km" }, { name: "address", label: "Address", wide: true }, { name: "phone", label: "Phone", type: "tel" }, { name: "email", label: "Email", type: "email" }, { name: "establishedYear", label: "Established", type: "number", required: true }, { name: "publicPage", label: "Public pages", type: "checkbox", wide: true, help: "Anyone can see the map and ask for student totals without signing in. Names and personal details are never shown there." }]} />
        </div>
      </Card>
      <Card className="self-start">
        <CardHeader title="Logo" description="JPG or PNG" />
        <div className="grid justify-items-start gap-3 px-4 pb-5 md:px-5">
          {data.hasLogo && <img src={`/api/settings/logo?v=${data.updatedAt}`} alt="School logo" className="max-h-24 max-w-full rounded-lg bg-white p-2" />}
          <input ref={input} type="file" aria-label="Logo file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="flex gap-2">
            <Button variant="outline" loading={pending} onClick={() => input.current?.click()}><ImageUp />{data.hasLogo ? "Replace" : "Upload"}</Button>
            {data.hasLogo && <Button variant="ghost" onClick={() => void run(() => api("/settings/logo", { method: "DELETE" }), "Logo removed")}>Remove</Button>}
          </div>
        </div>
      </Card>
    </div>
  );
}

const LEVEL = { PROVINCE: "Province", DISTRICT: "District", COMMUNE: "Commune", VILLAGE: "Village" };
function Geography() {
  const [text, setText] = useState(""), [q, setQ] = useState(""), [add, setAdd] = useState(false), confirm = useConfirm(), { run } = useAction();
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 250); return () => clearTimeout(t); }, [text]);
  const found = useApi<Awaited<ReturnType<typeof searchLocations>>>(q.length > 1 ? `/locations${query({ q })}` : null).data;
  const history = useApi<Awaited<ReturnType<typeof listHistory>>>("/locations/history").data;
  const remove = async (id: string) => { if (await confirm({ title: "Remove this former name?", confirmLabel: "Remove", danger: true })) void run(() => api(`/locations/history/${id}`, { method: "DELETE" }), "Former name removed"); };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="self-start">
        <CardHeader title="Find a location" description="Search all provinces, districts, communes and villages in Khmer or English" />
        <div className="relative mx-4 mb-4 md:mx-5">
          <Search className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-muted-foreground" aria-hidden />
          <Input aria-label="Search locations" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name or official code" className="pl-9" />
        </div>
        {q.length > 1 && found && (
          <ul className="max-h-96 divide-y overflow-y-auto border-t">
            {found.length ? found.map((l) => (
              <li key={`${l.code}${l.former}`} className="flex items-center justify-between gap-3 px-4 py-2 md:px-5">
                <span><span className="font-medium">{l.nameEn}</span> <span lang="km">{l.nameKm}</span><span className="block text-[13px] text-muted-foreground">{l.type}{l.path && ` in ${l.path}`}{l.former && ` · formerly ${l.former}`}</span></span>
                <span className="text-[13px] text-muted-foreground tabular-nums">{l.code}</span>
              </li>
            )) : <li className="px-5 py-8 text-center text-muted-foreground">No location matches “{q}”.</li>}
          </ul>
        )}
      </Card>
      <Card className="self-start">
        <CardHeader title="Former names" description="Old names and codes found in historical files. Imports match them to the current location." actions={<Button size="sm" variant="outline" onClick={() => setAdd(true)}><Plus />Add</Button>} />
        {history?.length ? (
          <ul className="divide-y border-t">
            {history.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-2 md:px-5">
                <span><span className="font-medium">{[h.nameEn, h.nameKm].filter(Boolean).join(" · ")}</span><span className="block text-[13px] text-muted-foreground">{LEVEL[h.level]} {h.code}{h.formerCode && ` (was ${h.formerCode})`}{h.validTo && ` · until ${fmtDate(h.validTo)}`}{h.note && ` · ${h.note}`}</span></span>
                <Button variant="ghost" size="icon" aria-label={`Remove ${h.nameEn ?? h.nameKm}`} onClick={() => void remove(h.id)}><Trash2 /></Button>
              </li>
            ))}
          </ul>
        ) : <p className="border-t px-5 py-8 text-center text-muted-foreground">None recorded yet.</p>}
      </Card>
      {add && (
        <FormDialog open onOpenChange={setAdd} title="Add a former name" schema={locationHistorySchema} submitLabel="Add" success="Former name added" initial={{ level: "DISTRICT", code: "", formerCode: "", nameEn: "", nameKm: "", validFrom: "", validTo: "", note: "" }}
          fields={[
            { name: "level", label: "Level", type: "select", required: true, options: Object.entries(LEVEL).map(([value, label]) => ({ value, label })) }, { name: "code", label: "Current official code", required: true, help: "Find it with the search" },
            { name: "nameEn", label: "Former name (English)" }, { name: "nameKm", label: "Former name (Khmer)", lang: "km" }, { name: "formerCode", label: "Former code" }, { name: "validTo", label: "Used until", type: "date" }, { name: "note", label: "Note", wide: true },
          ]}
          onSubmit={(body) => api("/locations/history", { body })} />
      )}
    </div>
  );
}

const words = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
function Audit() {
  const { get, set } = useUrlState(), page = Number(get("page")) || 1;
  const { data, error } = useApi<{ total: number; items: AuditRow[]; recordTypes: string[]; pageSize: number }>(`/audit${query({ page, pageSize: 30, recordType: get("recordType"), from: get("from"), to: get("to") })}`);
  return (
    <>
      <div className="mb-4 grid max-w-2xl gap-2 sm:grid-cols-3">
        <Select label="Record type" clearable placeholder="All record types" options={(data?.recordTypes ?? []).map((t) => ({ value: t, label: words(t) }))} value={get("recordType")} onChange={(v) => set({ recordType: v })} />
        <Input type="date" aria-label="From date" value={get("from")} onChange={(e) => set({ from: e.target.value })} />
        <Input type="date" aria-label="To date" value={get("to")} onChange={(e) => set({ to: e.target.value })} />
      </div>
      <Card>
        {error ? <ErrorState message={error.message} /> : !data ? <div className="p-4"><Skeleton className="h-96" /></div> : (
          <>
            <ol className="divide-y">
              {data.items.map((a) => (
                <li key={a.id} className="px-4 py-2.5 md:px-5">
                  <p><span className="font-medium">{words(a.action)}</span> · {a.recordType === "student" && a.recordId ? <Link href={`/students/${a.recordId}`} className="text-primary hover:underline dark:text-ring">Student record</Link> : words(a.recordType)} <span className="text-muted-foreground">by {a.userName ?? "unknown"} · {fmtDateTime(a.createdAt)}</span></p>
                  {changeLines(a.changes).slice(0, 8).map((l) => <p key={l} className="text-[13px] break-words text-muted-foreground">{l}</p>)}
                </li>
              ))}
              {!data.items.length && <li className="px-5 py-12 text-center text-muted-foreground">No activity in this period.</li>}
            </ol>
            <div className="border-t"><Pagination page={page} pageSize={data.pageSize} total={data.total} onPage={(p) => set({ page: String(p) }, true)} /></div>
          </>
        )}
      </Card>
    </>
  );
}

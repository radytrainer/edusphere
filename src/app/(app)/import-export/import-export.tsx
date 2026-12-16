"use client";
import { Download } from "lucide-react";
import Link from "next/link";
import { DataTable, ExportMenu, PageHeader, type TableColumn } from "@/components/common";
import { FilterBar, useFilters } from "@/components/filter-bar";
import { useSession } from "@/components/session";
import { Badge, Button, Card, Skeleton } from "@/components/ui/core";
import { Tab, TabPanel, Tabs, TabsList } from "@/components/ui/overlay";
import { useAction, useApi } from "@/hooks/use-data";
import { downloadFile, type Json } from "@/lib/api";
import { fmtDateTime } from "@/lib/utils";
import type { ImportRow } from "@/server/services/importer";
import { ImportWizard } from "./import-wizard";

export function ImportExport() {
  const { can } = useSession(), { get, set } = useFilters(), tab = get("tab") || (can("data.import") ? "import" : "export");
  return (
    <>
      <PageHeader title="Import & export" />
      <Tabs value={tab} onValueChange={(v) => set({ tab: v })}>
        <TabsList>
          {can("data.import") && <Tab value="import">Import students</Tab>}
          {can("data.export") && <Tab value="export">Export</Tab>}
          {can("data.import") && <Tab value="history">Import history</Tab>}
        </TabsList>
        {can("data.import") && <TabPanel value="import"><ImportWizard /></TabPanel>}
        {can("data.export") && <TabPanel value="export"><ExportCenter /></TabPanel>}
        {can("data.import") && <TabPanel value="history"><History /></TabPanel>}
      </Tabs>
    </>
  );
}

function ExportCenter() {
  const { can } = useSession(), { qs } = useFilters(), { data } = useApi<{ total: number }>(`/students${qs({ pageSize: 1 })}`);
  return (
    <div className="grid gap-4">
      <Card className="p-4 md:p-5">
        <h2 className="text-[15px] font-semibold">Student list</h2>
        <p className="mb-4 text-[13px] text-muted-foreground">Filter by generation, province, gender or program, or export everyone. Excel files include summary sheets and can be imported again.</p>
        <FilterBar />
        <ExportMenu path={`/students/export${qs()}`} label={`Export ${data ? data.total.toLocaleString("en-US") : "…"} students`} />
      </Card>
      {can("reports.view") && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-5">
          <div><h2 className="text-[15px] font-semibold">Reports</h2><p className="text-[13px] text-muted-foreground">Enrollment, academic, graduate and other reports as Excel, CSV or PDF.</p></div>
          <Button asChild variant="outline"><Link href="/reports">Open reports</Link></Button>
        </Card>
      )}
    </div>
  );
}

const STATUS = { UPLOADED: ["Not finished", "neutral"], VALIDATED: ["Not finished", "neutral"], PROCESSING: ["Processing", "blue"], COMPLETED: ["Completed", "green"], FAILED: ["Stopped", "red"] } as const;
type Row = Json<ImportRow>;
const badge = (r: Row) => <Badge tone={STATUS[r.status][1]}>{STATUS[r.status][0]}</Badge>;

function History() {
  const { data } = useApi<ImportRow[]>("/imports"), { user } = useSession(), { run } = useAction();
  const columns: TableColumn<Row>[] = [
    { key: "file", label: "File", cell: (r) => <span><span className="font-medium">{r.fileName}</span><span className="block text-[13px] text-muted-foreground">{r.generation?.name ?? "Generation from file"}{r.isHistorical && " · historical"}</span></span> },
    { key: "by", label: "Imported by", cell: (r) => <span>{r.createdByName}<span className="block text-[13px] text-muted-foreground">{fmtDateTime(r.createdAt)}</span></span> },
    { key: "status", label: "Status", cell: badge },
    { key: "total", label: "Total", numeric: true, cell: (r) => r.total }, { key: "imported", label: "Imported", numeric: true, cell: (r) => r.imported }, { key: "failed", label: "Failed", numeric: true, cell: (r) => r.failed },
    { key: "duplicates", label: "Duplicates", numeric: true, cell: (r) => r.duplicates }, { key: "skipped", label: "Skipped", numeric: true, cell: (r) => r.skipped },
    { key: "report", label: <span className="sr-only">Report</span>, className: "w-12", cell: (r) => r.createdById === user.id && r.failed + r.duplicates > 0 && <Button variant="ghost" size="icon" aria-label={`Error report for ${r.fileName}`} onClick={() => void run(() => downloadFile(`/imports/${r.id}/errors`))}><Download /></Button> },
  ];
  if (!data) return <Skeleton className="h-64" />;
  return (
    <Card>
      {data.length ? (
        <DataTable columns={columns} rows={data} rowKey={(r) => r.id} card={(r) => (
          <div><span className="flex items-center justify-between gap-2"><span className="truncate font-medium">{r.fileName}</span>{badge(r)}</span><span className="text-[13px] text-muted-foreground">{fmtDateTime(r.createdAt)} · {r.imported} of {r.total} imported</span></div>
        )} />
      ) : <p className="px-5 py-12 text-center text-muted-foreground">No imports yet.</p>}
    </Card>
  );
}

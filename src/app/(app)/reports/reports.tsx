"use client";
import { BarChart3, Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { COLORS, ColumnChart, Legend, type Datum } from "@/components/charts";
import { DataTable, ExportMenu, PageHeader, type TableColumn } from "@/components/common";
import { FilterBar, useFilters } from "@/components/filter-bar";
import { useSession } from "@/components/session";
import { Select } from "@/components/ui/combobox";
import { Button, Card, CardHeader, EmptyState, ErrorState, Skeleton } from "@/components/ui/core";
import { useApi } from "@/hooks/use-data";
import type { Json } from "@/lib/api";
import { isReportKey, REPORTS, type ReportKey } from "@/lib/reports";
import { cn, fmtNumber } from "@/lib/utils";
import type { Cell, ColumnType, Report, ReportRow } from "@/server/services/reports";

const PALETTE = [COLORS.blue, COLORS.orange, COLORS.aqua, COLORS.yellow];
const format = (v: Cell | undefined, type: ColumnType) => (v === null || v === undefined || v === "" ? "–" : type === "number" ? fmtNumber(Number(v)) : type === "percent" ? `${v}%` : type === "money" ? `$${fmtNumber(Number(v))}` : String(v));

export function Reports() {
  const { can } = useSession(), router = useRouter(), { get, set, qs } = useFilters();
  const allowed = (Object.keys(REPORTS) as ReportKey[]).filter((k) => (k === "academic" ? can("results.view") : k === "internship" || k === "employment" ? can("careers.view") : true));
  const key: ReportKey = isReportKey(get("report")) && allowed.includes(get("report") as ReportKey) ? (get("report") as ReportKey) : "enrollment";
  const def = REPORTS[key], groups = def.groupBy as readonly string[], groupBy = groups.includes(get("groupBy")) ? get("groupBy") : (groups[0] ?? "");
  const path = `/reports/${key}${qs({ groupBy })}`;
  const { data, error, isPending, refetch } = useApi<Report>(path);
  const [sort, setSort] = useState("");
  const rows = useMemo(() => {
    const [k, dir] = sort.split(":"), list = [...(data?.rows ?? [])];
    if (!k) return list;
    return list.sort((a, b) => {
      const x = a.cells[k], y = b.cells[k];
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "en", { numeric: true })) * (dir === "asc" ? 1 : -1);
    });
  }, [data, sort]);
  const drill = (r: Json<ReportRow>) => (r.drill ? `/students${qs(r.drill)}` : null);
  const series = data?.chart?.series.map((s, i) => ({ ...s, color: s.key.startsWith("other") ? COLORS.none : PALETTE[i] })) ?? [];
  const chart: (Datum & { row: Json<ReportRow> })[] = (data?.rows ?? []).slice(0, 30).map((row) => ({ ...row.cells, label: String(row.cells[data!.chart?.x ?? "label"] ?? ""), row }));
  const columns: TableColumn<Json<ReportRow>>[] = (data?.columns ?? []).map((c, i) => ({
    key: c.key, label: c.label, numeric: c.type !== "text", sort: c.key,
    cell: (r) => { const href = i === 0 ? drill(r) : null, text = format(r.cells[c.key], c.type); return href ? <button type="button" onClick={() => router.push(href)} className="min-w-32 text-left font-medium underline-offset-4 hover:text-primary hover:underline dark:hover:text-ring">{text}</button> : <span className={cn(i === 0 && "font-medium")}>{text}</span>; },
  }));
  const fresh = data?.key === key;
  return (
    <>
      <PageHeader title="Reports" description="Choose a report, then filter, group, sort or export it." actions={<><Button variant="outline" onClick={() => window.print()}><Printer />Print</Button>{can("data.export") && <ExportMenu path={path} />}</>} />
      <div className="grid gap-4 lg:grid-cols-[13.5rem_minmax(0,1fr)] print:block">
        <nav aria-label="Reports" className="no-print hidden lg:block"><ul className="sticky top-18 grid gap-0.5">{allowed.map((k) => <li key={k}><button type="button" aria-current={k === key ? "page" : undefined} onClick={() => { setSort(""); set({ report: k, groupBy: null }); }} className={cn("w-full rounded-lg px-3 py-2 text-left font-medium transition-colors", k === key ? "bg-primary-soft text-primary dark:text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>{REPORTS[k].title}</button></li>)}</ul></nav>
        <div className="min-w-0">
          <div className="no-print mb-3 lg:hidden"><Select label="Report" options={allowed.map((k) => ({ value: k, label: REPORTS[k].title }))} value={key} onChange={(v) => { setSort(""); set({ report: v, groupBy: null }); }} /></div>
          <FilterBar />
          <Card>
            <CardHeader title={def.title} description={def.description} actions={groups.length > 1 && <label className="no-print flex items-center gap-2 text-[13px] text-muted-foreground">Group by<span className="w-40"><Select label="Group by" options={groups.map((g) => ({ value: g, label: g[0].toUpperCase() + g.slice(1) }))} value={groupBy} onChange={(v) => { setSort(""); set({ groupBy: v }); }} /></span></label>} />
            {error ? <ErrorState message={error.message} retry={() => void refetch()} /> : isPending || !fresh ? <div className="grid gap-3 p-5" aria-busy><Skeleton className="h-16" /><Skeleton className="h-64" /></div> : !data.rows.length ? (
              <EmptyState icon={BarChart3} title="Nothing to report yet">{key === "academic" ? "Averages appear once every assessment of a course has a score." : "No records match. Try removing a filter."}</EmptyState>
            ) : (
              <>
                <dl className="flex flex-wrap gap-x-10 gap-y-3 border-t px-4 py-4 md:px-5">{data.summary.map((s) => <div key={s.label}><dt className="text-[13px] text-muted-foreground">{s.label}</dt><dd className="text-xl font-semibold tabular-nums">{format(s.value, s.type)}</dd></div>)}</dl>
                {data.chart && <div className="pb-3">{series.length > 1 && <Legend series={series} />}<div className="px-3"><ColumnChart data={chart} series={series} unit={data.chart.unit} stacked={data.chart.type === "stacked"} height={280} onSelect={(d) => { const href = drill(d.row); if (href) router.push(href); }} /></div>{data.rows.length > chart.length && <p className="px-5 text-[13px] text-muted-foreground">The chart shows the first {chart.length} of {data.rows.length} rows.</p>}</div>}
                <DataTable columns={columns} rows={rows} rowKey={(r) => JSON.stringify(r.cells)} sort={sort} onSort={setSort} />
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

"use client";
import { ArrowLeft, MapPinned } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ChartCard, COLORS, ColumnChart, GENDER_SERIES, RowChart, type Series } from "@/components/charts";
import { PageHeader, StatusBadge, StudentName } from "@/components/common";
import { Choropleth } from "@/components/choropleth";
import { FilterBar, useFilters } from "@/components/filter-bar";
import { Select } from "@/components/ui/combobox";
import { Button, Card, CardHeader, EmptyState, ErrorState, Skeleton } from "@/components/ui/core";
import { useApi } from "@/hooks/use-data";
import type { Json } from "@/lib/api";
import { ADDRESS_TYPE, options } from "@/lib/labels";
import { cn, fmtNumber, percent } from "@/lib/utils";
import type { MapData, Overview } from "@/server/services/analytics";
import type { StudentListItem } from "@/server/services/students";

type Province = MapData["provinces"][number];
const total: Series[] = [{ key: "total", label: "Students", color: COLORS.blue }];

function ProvinceDetail({ province, rank, onBack }: { province: Json<Province>; rank: number; onBack: () => void }) {
  const { qs } = useFilters(), router = useRouter(), top = useRef<HTMLDivElement>(null);
  // The details sit below the map, so bring them into view after a province is chosen.
  useEffect(() => { top.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); }, []);
  const scope = { provinceCode: province.code };
  const { data, error, refetch } = useApi<Overview>(`/analytics/overview${qs(scope)}`);
  const students = useApi<{ total: number; items: StudentListItem[] }>(`/students${qs({ ...scope, pageSize: 8, sort: "generation:desc" })}`);
  const open = (d: { filter: Record<string, string> }) => router.push(`/students${qs({ ...scope, ...d.filter })}`);
  const ready = data && (data.totals.total === 0 || data.byProvince[0]?.key === province.code);
  return (
    <div ref={top} className="grid scroll-mt-18 gap-4 lg:col-span-5 lg:grid-cols-6">
      <Card className="p-4 md:p-5 lg:col-span-6">
        <Button variant="link" size="inline" onClick={onBack} className="mb-2 dark:text-ring"><ArrowLeft />All provinces</Button>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-xl font-semibold">{province.nameEn} <span lang="km" className="font-normal text-muted-foreground">{province.nameKm}</span></h2>
          <Button asChild variant="outline"><Link href={`/students${qs(scope)}`}>Open student list</Link></Button>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {([["Students", fmtNumber(province.total)], ["Male", `${fmtNumber(province.male)} (${percent(province.male, province.total)}%)`], ["Female", `${fmtNumber(province.female)} (${percent(province.female, province.total)}%)`], ["Share of all students", `${province.share}%`], ["Rank", province.total ? `${rank} of 25` : "–"], ["Generations represented", ready ? data.totals.generations : "…"]] as const).map(([k, v]) => <div key={k}><dt className="text-[13px] text-muted-foreground">{k}</dt><dd className="text-lg font-semibold tabular-nums">{v}</dd></div>)}
        </dl>
      </Card>
      {error ? <Card className="lg:col-span-6"><ErrorState message={error.message} retry={() => void refetch()} /></Card> : !ready ? <Skeleton className="h-72 lg:col-span-6" /> : data.totals.total === 0 ? (
        <Card className="lg:col-span-6"><EmptyState icon={MapPinned} title="No students from this province">Change the filters, or choose what “province” means above the map.</EmptyState></Card>
      ) : (
        <>
          <ChartCard title="Generations" data={data.byGeneration} series={GENDER_SERIES} legend onSelect={open} className="lg:col-span-4"><ColumnChart data={data.byGeneration} series={GENDER_SERIES} stacked onSelect={open} height={220} /></ChartCard>
          <ChartCard title="Programs" data={data.byProgram} series={total} onSelect={open} className="lg:col-span-2"><RowChart data={data.byProgram} series={total} onSelect={open} /></ChartCard>
          <ChartCard title="Districts" data={data.byDistrict.slice(0, 12)} series={total} onSelect={open} className="lg:col-span-3"><RowChart data={data.byDistrict.slice(0, 12)} series={total} onSelect={open} labelWidth={150} /></ChartCard>
          <ChartCard title="Age" data={data.byAge} series={total} className="lg:col-span-3"><ColumnChart data={data.byAge} series={total} /></ChartCard>
          <Card className="lg:col-span-6">
            <CardHeader title="Students" actions={students.data && students.data.total > 8 && <Link href={`/students${qs(scope)}`} className="text-[13px] font-medium text-primary hover:underline dark:text-ring">See all {students.data.total}</Link>} />
            <ul className="grid divide-y border-t">{students.data?.items.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-2.5"><StudentName student={s} href={`/students/${s.id}`} code={s.studentCode} /><span className="flex items-center gap-3"><span className="hidden text-muted-foreground sm:inline">{s.generation.name}{s.program && ` · ${s.program.code}`}</span><StatusBadge status={s.status} /></span></li>)}</ul>
          </Card>
        </>
      )}
    </div>
  );
}

export function StudentMap() {
  const { qs, get, set } = useFilters(), router = useRouter();
  const selected = get("province"), basis = get("provinceBasis") || "PERMANENT";
  const { data, error, isPending, refetch } = useApi<MapData>(`/analytics/map${qs({ provinceCode: null, districtCode: null })}`);
  const overview = useApi<Overview>(selected ? null : `/analytics/overview${qs({ provinceCode: null, districtCode: null })}`);
  const ranking = [...(data?.provinces ?? [])].sort((a, b) => b.total - a.total || a.code.localeCompare(b.code));
  const province = ranking.find((p) => p.code === selected), max = ranking[0]?.total ?? 0;
  const choose = (code: string) => set({ province: code === selected ? null : code });
  const districts = overview.data?.byDistrict.filter((d) => d.key !== "none").slice(0, 15).map((d) => ({ ...d, label: `${d.label} (${d.province})` })) ?? [];
  return (
    <>
      <PageHeader title="Student map" description="Where students come from, by province and district." />
      <div className="no-print mb-2 max-w-60"><Select label="Province means" options={options(ADDRESS_TYPE)} value={basis} onChange={(v) => set({ provinceBasis: v === "PERMANENT" ? null : v })} /></div>
      <FilterBar hide={["provinceCode", "provinceBasis"]} />
      {error ? <Card><ErrorState message={error.message} retry={() => void refetch()} /></Card> : isPending ? <Skeleton className="h-[32rem]" /> : (
        <div className="grid gap-4 lg:grid-cols-5">
          <Card className="lg:col-span-3 lg:self-start">
            <CardHeader title={ADDRESS_TYPE[basis as keyof typeof ADDRESS_TYPE]} description={`${fmtNumber(data.total)} students${data.unrecorded ? `, ${fmtNumber(data.unrecorded)} without a recorded province` : ""}`} />
            <Choropleth data={data} selected={selected} onSelect={choose} />
          </Card>
          <Card className="flex flex-col lg:col-span-2 lg:max-h-[44rem]">
            <CardHeader title="Province ranking" description="Select a province for its details" />
            <ol className="overflow-y-auto border-t p-1.5">
              {ranking.map((p, i) => (
                <li key={p.code}><button type="button" onClick={() => choose(p.code)} aria-pressed={p.code === selected} className={cn("grid w-full grid-cols-[1.5rem_1fr_auto] items-center gap-x-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-muted", p.code === selected && "bg-primary-soft hover:bg-primary-soft")}>
                  <span className="text-[13px] text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className="truncate"><span className="font-medium">{p.nameEn}</span> <span lang="km" className="text-[13px] text-muted-foreground">{p.nameKm}</span></span>
                  <span className="tabular-nums"><span className="font-medium">{fmtNumber(p.total)}</span> <span className="inline-block w-12 text-right text-[13px] text-muted-foreground">{p.share}%</span></span>
                  <span className="col-start-2 col-end-4 mt-1 h-1.5 rounded-full bg-muted"><span className="block h-full rounded-full bg-[var(--series-1)] transition-[width] duration-300" style={{ width: `${max ? (p.total / max) * 100 : 0}%` }} /></span>
                </button></li>
              ))}
            </ol>
          </Card>
          {province ? <ProvinceDetail key={province.code} province={province} rank={ranking.indexOf(province) + 1} onBack={() => set({ province: null })} /> : (
            <ChartCard title="Top districts" description="Student origins at district level" data={districts} series={total} className="lg:col-span-5" onSelect={(d) => router.push(`/students${qs({ districtCode: d.key })}`)}>
              <RowChart data={districts} series={total} labelWidth={210} onSelect={(d) => router.push(`/students${qs({ districtCode: d.key })}`)} />
            </ChartCard>
          )}
        </div>
      )}
    </>
  );
}

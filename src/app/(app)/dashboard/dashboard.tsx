"use client";
import { BookOpen, GraduationCap, Layers, MapPin, UserRoundX, Users, UserRoundCheck, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChartCard, COLORS, ColumnChart, GENDER_SERIES, GenderDonut, GrowthChart, RowChart, type Series } from "@/components/charts";
import { Counter, ExportMenu, PageHeader } from "@/components/common";
import { FilterBar, useFilters } from "@/components/filter-bar";
import { useSession } from "@/components/session";
import { Card, EmptyState, ErrorState, Skeleton, Button } from "@/components/ui/core";
import { useApi } from "@/hooks/use-data";
import { cn, fmtNumber, percent } from "@/lib/utils";
import type { Overview } from "@/server/services/analytics";

const total: Series[] = [{ key: "total", label: "Students", color: COLORS.blue }];

export function Dashboard() {
  const router = useRouter(), { can } = useSession(), { qs } = useFilters();
  const { data, error, isPending, refetch } = useApi<Overview>(`/analytics/overview${qs()}`);
  const list = (filter: Record<string, string>) => `/students${qs(filter)}`;
  const open = (d: { filter: Record<string, string> }) => router.push(list(d.filter));
  const t = data?.totals;
  const tiles: { label: string; value?: number; note?: string; icon: LucideIcon; href: string }[] = [
    { label: "Total students", value: t?.total, note: t && `${fmtNumber(t.male)} male · ${fmtNumber(t.female)} female${t.otherGender ? ` · ${t.otherGender} other or not recorded` : ""}`, icon: Users, href: list({}) },
    { label: "Currently studying", value: t?.studying, note: t && `${percent(t.studying, t.total)}% of students`, icon: UserRoundCheck, href: list({ status: "ACTIVE" }) },
    { label: "Graduated", value: t?.graduated, note: t && `${percent(t.graduated, t.total)}% of students`, icon: GraduationCap, href: list({ status: "GRADUATED" }) },
    { label: "Dropped out", value: t?.droppedOut, note: t && `${percent(t.droppedOut, t.total)}% of students`, icon: UserRoundX, href: list({ status: "DROPPED_OUT" }) },
    { label: "Generations", value: t?.generations, icon: Layers, href: "/generations" },
    { label: "Programs", value: t?.programs, icon: BookOpen, href: "/programs" },
    { label: "Provinces represented", value: t?.provinces, icon: MapPin, href: `/map${qs()}` },
  ];
  return (
    <>
      <PageHeader title="Dashboard" description="Live figures from student records. Select any chart element to see the students behind it." actions={can("data.export") && <ExportMenu path={`/analytics/export${qs()}`} label="Export report" />} />
      <FilterBar />
      {error ? <Card><ErrorState message={error.message} retry={() => void refetch()} /></Card> : isPending ? (
        <div className="grid gap-4 md:grid-cols-4" aria-busy>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28" />)}{Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-80 md:col-span-2" />)}</div>
      ) : !data.totals.total && !qs() ? (
        <Card><EmptyState icon={Users} title="No students yet" action={<div className="flex gap-2">{can("students.create") && <Button asChild><Link href="/students/new">Register a student</Link></Button>}{can("data.import") && <Button asChild variant="outline"><Link href="/import-export">Import from Excel</Link></Button>}</div>}>Create a generation, then register or import its students. Charts fill in as records are added.</EmptyState></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-12 md:gap-4 lg:col-span-6">
            {tiles.map((s, i) => (
              <motion.div key={s.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: i * 0.03 }} className={cn(i === 0 && "col-span-2", i < 4 ? "md:col-span-3" : "md:col-span-4")}>
                <Link href={s.href} className="flex h-full flex-col rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-ring">
                  <span className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">{s.label}<s.icon className="size-4 shrink-0" aria-hidden /></span>
                  <span className="mt-1 text-2xl font-semibold"><Counter value={s.value ?? 0} /></span>
                  {s.note && <span className="mt-0.5 text-xs text-muted-foreground">{s.note}</span>}
                </Link>
              </motion.div>
            ))}
          </div>
          <ChartCard title="Recruitment by generation" description="Students by graduation year" data={data.byGeneration} series={GENDER_SERIES} legend onSelect={open} className="lg:col-span-4"><ColumnChart data={data.byGeneration} series={GENDER_SERIES} stacked onSelect={open} height={280} /></ChartCard>
          <ChartCard title="Gender" data={data.byGender} series={total} onSelect={open} className="lg:col-span-2"><GenderDonut data={data.byGender} onSelect={open} /></ChartCard>
          <ChartCard title="Annual growth" description="Total students recruited, generation by generation" data={data.growth} series={[{ key: "cumulative", label: "Total to date", color: COLORS.blue }, { key: "total", label: "In this generation", color: COLORS.aqua }]} onSelect={open} className="lg:col-span-3"><GrowthChart data={data.growth} series={[{ key: "cumulative", label: "Total to date", color: COLORS.blue }]} onSelect={open} /></ChartCard>
          <ChartCard title="Age" description="Current age of each student" data={data.byAge} series={total} onSelect={(d) => Object.keys(d.filter).length && open(d)} className="lg:col-span-3"><ColumnChart data={data.byAge} series={total} onSelect={(d) => Object.keys(d.filter).length && open(d)} /></ChartCard>
          <ChartCard title="Provinces" description={data.byProvince.length > 10 ? "Ten most common origins" : undefined} data={data.byProvince.slice(0, 10)} series={total} onSelect={open} className="lg:col-span-2"><RowChart data={data.byProvince.slice(0, 10)} series={total} onSelect={open} labelWidth={130} /></ChartCard>
          <ChartCard title="Status" data={data.byStatus} series={total} onSelect={open} className="lg:col-span-2"><RowChart data={data.byStatus} series={total} onSelect={open} /></ChartCard>
          <div className="grid gap-4 lg:col-span-2">
            <ChartCard title="Programs" data={data.byProgram} series={total} onSelect={open}><RowChart data={data.byProgram} series={total} onSelect={open} /></ChartCard>
            <ChartCard title="Year 1 and Year 2" description={data.academicYear ? `Academic year ${data.academicYear.name}` : undefined} data={data.yearLevels} series={GENDER_SERIES} legend onSelect={open}><ColumnChart data={data.yearLevels} series={GENDER_SERIES} onSelect={open} height={170} /></ChartCard>
          </div>
        </div>
      )}
    </>
  );
}

"use client";
import { ChartColumn, Table2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart, ResponsiveContainer, Text, Tooltip, XAxis, YAxis } from "recharts";
import { cn, fmtNumber, percent } from "@/lib/utils";
import { Button, Card, CardHeader } from "./ui/core";

export type Series = { key: string; label: string; color: string };
export type Datum = { label: string } & Record<string, unknown>;
export const COLORS = { blue: "var(--series-1)", orange: "var(--series-2)", aqua: "var(--series-3)", yellow: "var(--series-4)", none: "var(--series-none)" };
/** Same colour for the same group on every chart. */
export const GENDER_SERIES: Series[] = [{ key: "male", label: "Male", color: COLORS.blue }, { key: "female", label: "Female", color: COLORS.orange }];

const axis = { tickLine: false, axisLine: false, tick: { fill: "var(--muted-foreground)", fontSize: 12 } } as const;
type Unit = "number" | "percent";
const show = (v: unknown, unit: Unit) => (v == null ? "–" : unit === "percent" ? `${v}%` : fmtNumber(Number(v)));

function Tip({ active, payload, series, unit = "number", clickable, total }: { active?: boolean; payload?: readonly { payload?: unknown }[]; series: Series[]; unit?: Unit; clickable?: boolean; total?: number }) {
  const row = payload?.[0]?.payload as Datum | undefined;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border bg-card px-3 py-2 text-[13px] shadow-lg">
      <p className="mb-1 font-medium">{row.label}</p>
      {series.map((s) => <p key={s.key} className="flex items-center gap-2"><span className="size-2.5 rounded-[3px]" style={{ background: s.color }} /><span className="text-muted-foreground">{s.label}</span><span className="ml-auto pl-3 font-medium tabular-nums">{show(row[s.key], unit)}{total ? ` (${percent(Number(row[s.key]), total)}%)` : ""}</span></p>)}
      {clickable && <p className="mt-1 text-xs text-muted-foreground">Click to see students</p>}
    </div>
  );
}
export const Legend = ({ series }: { series: Series[] }) => (
  <ul className="flex flex-wrap gap-x-4 gap-y-1 px-4 pb-1 text-[13px] text-muted-foreground md:px-5">{series.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />{s.label}</li>)}</ul>
);

/** Group names wrap inside their own column instead of running into the next one. */
function NameTick({ x, y, payload, width, count }: { x?: number | string; y?: number | string; payload?: { value: string }; width?: number | string; count: number }) {
  return <Text x={x} y={y} width={Number(width ?? 0) / count - 4} maxLines={3} textAnchor="middle" verticalAnchor="start" fill="var(--muted-foreground)" fontSize={12} lineHeight={14}>{payload?.value ?? ""}</Text>;
}

type ChartProps<T extends Datum> = { data: T[]; series: Series[]; onSelect?: (d: T) => void; unit?: Unit; height?: number; stacked?: boolean };

export function ColumnChart<T extends Datum>({ data, series, onSelect, unit = "number", height = 260, stacked }: ChartProps<T>) {
  // Years can skip labels without losing meaning; named groups cannot, so those wrap instead.
  const named = data.length <= 12 && data.some((d) => !/^(Generation )?\d{4}$/.test(d.label));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={2} barCategoryGap="24%">
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="label" {...axis} tick={named ? <NameTick count={data.length} /> : axis.tick} interval={named ? 0 : "preserveStartEnd"} height={named ? 54 : 30} minTickGap={12} tickFormatter={(v: string) => v.replace(/^Generation /, "")} />
        <YAxis {...axis} allowDecimals={false} width={52} domain={unit === "percent" ? [0, 100] : undefined} tickFormatter={(v: number) => show(v, unit)} />
        <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.7 }} content={<Tip series={series} unit={unit} clickable={Boolean(onSelect)} />} />
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} maxBarSize={36} stackId={stacked ? "a" : undefined} radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : 0}
            stroke={stacked ? "var(--card)" : undefined} strokeWidth={stacked ? 1 : 0} animationDuration={400} className={onSelect && "cursor-pointer"} onClick={onSelect && ((_, index) => onSelect(data[index]))} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RowChart<T extends Datum>({ data, series, onSelect, unit = "number", labelWidth = 116 }: ChartProps<T> & { labelWidth?: number }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(90, data.length * 32 + 10)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 44, left: 0, bottom: 0 }}>
        <XAxis type="number" hide domain={[0, "dataMax"]} />
        <YAxis type="category" dataKey="label" {...axis} width={labelWidth} interval={0} />
        <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.7 }} content={<Tip series={series} unit={unit} clickable={Boolean(onSelect)} />} />
        {series.map((s) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} barSize={16} radius={[0, 4, 4, 0]} animationDuration={400} className={onSelect && "cursor-pointer"} onClick={onSelect && ((_, index) => onSelect(data[index]))}>
            <LabelList dataKey={s.key} position="right" fill="var(--foreground)" fontSize={12} formatter={(v: unknown) => show(v, unit)} />
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GrowthChart<T extends Datum>({ data, series, onSelect, height = 260 }: ChartProps<T>) {
  const s = series[0];
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }} className={onSelect && "cursor-pointer"} onClick={onSelect && ((state) => { const d = data[Number(state.activeTooltipIndex)]; if (d) onSelect(d); })}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={16} /><YAxis {...axis} width={52} tickFormatter={(v: number) => fmtNumber(v)} />
        <Tooltip cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }} content={<Tip series={series} clickable={Boolean(onSelect)} />} />
        <Area dataKey={s.key} name={s.label} type="monotone" stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={0.12} animationDuration={400} activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

const GENDER_COLOR: Record<string, string> = { MALE: COLORS.blue, FEMALE: COLORS.orange };
export function GenderDonut<T extends Datum & { key: string; total: number }>({ data, onSelect }: { data: T[]; onSelect?: (d: T) => void }) {
  const total = data.reduce((s, d) => s + d.total, 0);
  return (
    <div data-donut className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 py-2">
      <div className="relative size-48">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<Tip series={[{ key: "total", label: "Students", color: COLORS.none }]} clickable={Boolean(onSelect)} total={total} />} />
            <Pie data={data} dataKey="total" nameKey="label" innerRadius="68%" outerRadius="100%" stroke="var(--card)" strokeWidth={2} animationDuration={400} onClick={onSelect && ((_, i) => onSelect(data[i]))} className={onSelect && "cursor-pointer"}>
              {data.map((d) => <Cell key={d.key} fill={GENDER_COLOR[d.key] ?? COLORS.none} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-2xl font-semibold">{fmtNumber(total)}</span><span className="text-[13px] text-muted-foreground">students</span></div>
      </div>
      <ul className="grid gap-2">{data.map((d) => (
        <li key={d.key} className="flex items-center gap-2"><span className="size-2.5 rounded-[3px]" style={{ background: GENDER_COLOR[d.key] ?? COLORS.none }} aria-hidden /><span className="w-24 text-muted-foreground">{d.label}</span><span className="font-medium tabular-nums">{fmtNumber(d.total)}</span><span className="text-[13px] text-muted-foreground tabular-nums">{percent(d.total, total)}%</span></li>
      ))}</ul>
    </div>
  );
}

/** Every chart can be read as a table, for exact values and screen readers. */
export function ChartCard<T extends Datum>({ title, description, data, series, children, className, legend, onSelect, unit = "number" }: { title: string; description?: string; data: T[]; series: Series[]; children: ReactNode; className?: string; legend?: boolean; onSelect?: (d: T) => void; unit?: Unit }) {
  const [table, setTable] = useState(false);
  return (
    <Card className={cn("flex min-w-0 flex-col", className)}>
      <CardHeader title={title} description={description} actions={data.length > 0 && <Button variant="ghost" size="icon" className="no-print -mt-1 -mr-2 text-muted-foreground" aria-label={table ? `Show ${title} as a chart` : `Show ${title} as a table`} onClick={() => setTable(!table)}>{table ? <ChartColumn /> : <Table2 />}</Button>} />
      {!data.length ? <p className="px-5 py-12 text-center text-muted-foreground">No students match these filters.</p> : table ? (
        <div className="max-h-80 overflow-auto border-t"><table className="w-full"><thead className="sticky top-0 bg-card text-[13px] text-muted-foreground"><tr className="border-b"><th scope="col" className="h-9 px-5 text-left font-medium">Group</th>{series.map((s) => <th key={s.key} scope="col" className="px-5 text-right font-medium">{s.label}</th>)}</tr></thead>
          <tbody>{data.map((d, i) => <tr key={i} className="border-b last:border-0"><td className="px-5 py-2">{onSelect ? <button type="button" onClick={() => onSelect(d)} className="text-left underline-offset-4 hover:underline">{d.label}</button> : d.label}</td>{series.map((s) => <td key={s.key} className="px-5 text-right">{show(d[s.key], unit)}</td>)}</tr>)}</tbody></table></div>
      ) : <div className="flex flex-1 flex-col pb-4 has-[[data-donut]]:justify-center">{legend && <Legend series={series} />}<div className="px-3">{children}</div></div>}
    </Card>
  );
}

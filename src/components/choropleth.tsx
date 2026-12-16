"use client";
import { useQuery } from "@tanstack/react-query";
import { geoMercator, geoPath } from "d3-geo";
import { interpolateRgb } from "d3-interpolate";
import type { FeatureCollection, MultiPolygon } from "geojson";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import { GenderCounts } from "@/components/gender-counts";
import { ErrorState, Skeleton } from "@/components/ui/core";
import { cn, fmtNumber } from "@/lib/utils";

/** `null` is a small group whose exact size is not shown to visitors. It is shaded as the lowest step. */
export type MapProvince = { code: string; nameEn: string; nameKm: string; total: number | null; male: number | null; female: number | null; share?: number };
const shade = (p?: MapProvince) => (p ? (p.total ?? 1) : 0);

type Geo = FeatureCollection<MultiPolygon, { code: string }>;
const W = 720, H = 600;
const STEPS = 5;

/** Round class limits such as 1–20, 21–40. */
function breaks(max: number) {
  if (max <= STEPS) return Array.from({ length: max }, (_, i) => i + 1);
  const raw = max / STEPS, unit = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * unit).find((s) => s >= raw && Number.isInteger(s)) ?? Math.ceil(raw);
  return Array.from({ length: Math.ceil(max / step) }, (_, i) => (i + 1) * step);
}
/** Reads the ramp from the theme, so light and dark each use their own steps. */
function useRamp() {
  const { resolvedTheme } = useTheme(), [ends, setEnds] = useState(["#cce3fd", "#0e3d7e"]);
  useEffect(() => { const s = getComputedStyle(document.documentElement); setEnds([s.getPropertyValue("--map-from").trim(), s.getPropertyValue("--map-to").trim()]); }, [resolvedTheme]);
  return useMemo(() => interpolateRgb(ends[0], ends[1]), [ends]);
}

/** `fill` takes all the space of the parent and writes names on the provinces that have room for them. */
export function Choropleth({ data, selected, onSelect, fill: full }: { data: { provinces: MapProvince[] }; selected: string; onSelect: (code: string) => void; fill?: boolean }) {
  const geo = useQuery<Geo>({ queryKey: ["geo"], queryFn: async () => { const r = await fetch("/geo/cambodia-provinces.json"); if (!r.ok) throw new Error("The map outline could not be loaded"); return r.json(); }, staleTime: Infinity });
  const ramp = useRamp(), box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ code: string; x: number; y: number } | null>(null);
  const shapes = useMemo(() => {
    if (!geo.data) return [];
    const path = geoPath(geoMercator().fitExtent([[8, 8], [W - 8, H - 8]], geo.data));
    return geo.data.features.map((f) => { const [[x0], [x1]] = path.bounds(f); return { code: f.properties.code, d: path(f) ?? "", at: path.centroid(f), width: x1 - x0 }; });
  }, [geo.data]);
  const byCode = new Map(data.provinces.map((p) => [p.code, p]));
  const limits = breaks(Math.max(0, ...data.provinces.map(shade)));
  const colorAt = (i: number) => ramp(limits.length > 1 ? i / (limits.length - 1) : 0.6);
  const fill = (n: number) => (n ? colorAt(limits.findIndex((l) => n <= l)) : "var(--map-empty)");
  if (geo.error) return <ErrorState message={geo.error.message} retry={() => void geo.refetch()} />;
  if (!geo.data) return <Skeleton className={full ? "size-full" : "mx-4 mb-4 aspect-[6/5]"} />;
  const p = hover && byCode.get(hover.code);
  // The active province is drawn last, so its outline is not covered by neighbours.
  const ordered = [...shapes].sort((a, b) => Number(a.code === selected || a.code === hover?.code) - Number(b.code === selected || b.code === hover?.code));
  return (
    <div ref={box} className={full ? "relative flex size-full flex-col" : "relative px-2 pb-4"} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Map of Cambodia, with provinces shaded by number of students. The ranking lists the same figures." className={full ? "min-h-0 w-full flex-1" : "h-auto w-full"}>
        {ordered.map((s) => (
          <path key={s.code} d={s.d} fill={fill(shade(byCode.get(s.code)))} strokeLinejoin="round"
            stroke={s.code === selected || s.code === hover?.code ? "var(--foreground)" : "var(--card)"} strokeWidth={s.code === selected ? 2.5 : s.code === hover?.code ? 1.75 : 1}
            className="cursor-pointer transition-[fill] duration-300"
            onPointerMove={(e) => { const r = box.current!.getBoundingClientRect(); if (e.pointerType !== "touch") setHover({ code: s.code, x: e.clientX - r.left, y: e.clientY - r.top }); }}
            onClick={() => onSelect(s.code)} />
        ))}
        {full && shapes.map((s) => {
          const name = byCode.get(s.code), n = name?.total;
          return name && s.width > name.nameEn.length * 6 && (
            <text key={s.code} x={s.at[0]} y={s.at[1]} textAnchor="middle" aria-hidden fontSize={10} fill="var(--foreground)" stroke="var(--card)" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke" className="pointer-events-none hidden font-medium md:inline">
              {name.nameEn}{n != null && <tspan x={s.at[0]} dy={12} fontWeight={700}>{fmtNumber(n)}</tspan>}
            </text>
          );
        })}
      </svg>
      {p && hover && (
        <div className="pointer-events-none absolute z-10 w-52 rounded-lg border bg-card px-3 py-2 text-[13px] shadow-lg" style={{ left: Math.max(0, Math.min(hover.x + 14, (box.current?.clientWidth ?? 0) - 216)), top: Math.max(0, hover.y - 96) }}>
          <p className="font-medium">{p.nameEn} <span lang="km" className="font-normal text-muted-foreground">{p.nameKm}</span></p>
          {p.total === null ? <p>Too few students to show</p> : <>
            <p><span className="font-semibold tabular-nums">{fmtNumber(p.total)}</span> students{p.share !== undefined && ` (${p.share}%)`}</p>
            {p.male !== null && <GenderCounts male={p.male} female={p.female!} className="mt-1 gap-x-3" />}
          </>}
        </div>
      )}
      <div className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 text-xs text-muted-foreground", full && "border-t bg-card px-4 py-2 md:px-6")}>
        <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Students per province">
          <li className="flex items-center gap-1.5"><span className="size-3 rounded-[3px] border" style={{ background: "var(--map-empty)" }} />0</li>
          {limits.map((l, i) => <li key={l} className="flex items-center gap-1.5 tabular-nums"><span className="size-3 rounded-[3px]" style={{ background: colorAt(i) }} />{(limits[i - 1] ?? 0) + 1 === l ? l : `${(limits[i - 1] ?? 0) + 1}–${l}`}</li>)}
        </ul>
        <span>Boundaries: geoBoundaries, © <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors (ODbL)</span>
      </div>
    </div>
  );
}

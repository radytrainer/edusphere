"use client";
import { ListOrdered, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Choropleth } from "@/components/choropleth";
import { GenderCounts } from "@/components/gender-counts";
import { Select } from "@/components/ui/combobox";
import { Button, ErrorState, Skeleton } from "@/components/ui/core";
import { useApi, useUrlState } from "@/hooks/use-data";
import { query } from "@/lib/api";
import { cn, fmtNumber } from "@/lib/utils";
import type { ExploreInfo, PublicMap } from "@/server/services/public";
import { HIDDEN, people } from "../shared";

/** Beside the map on wide screens, over it on phones. */
function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside aria-label={title} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }} className="absolute inset-0 z-20 flex flex-col bg-background lg:static lg:w-[30rem] lg:shrink-0 lg:border-r">
      <div className="flex h-14 shrink-0 items-center justify-between border-b bg-card pr-2 pl-4">
        <h2 className="text-base font-semibold">{title}</h2>
        <Button variant="ghost" size="icon" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}><X /></Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </aside>
  );
}

export function Explore({ info }: { info: ExploreInfo }) {
  const { get, set } = useUrlState(), generationId = get("generationId"), programId = get("programId");
  const [listOpen, setListOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const { data, error, refetch } = useApi<PublicMap>(`/public/map${query({ generationId, programId })}`);
  const ranking = [...(data?.provinces ?? [])].sort((a, b) => (b.total ?? 0.5) - (a.total ?? 0.5) || a.code.localeCompare(b.code));
  const max = Math.max(1, ...ranking.map((p) => p.total ?? 0)), chosen = ranking.find((p) => p.code === selected);
  const choose = (code: string) => setSelected(code === selected ? "" : code);
  const close = () => { document.getElementById("open-provinces")?.focus(); setListOpen(false); };
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">Student map</h1>
      <div className="flex shrink-0 flex-wrap gap-2 border-b bg-card px-4 py-2.5 md:px-6">
        <Button id="open-provinces" variant="outline" className="w-full sm:w-auto" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}><ListOrdered />Provinces</Button>
        <div className="min-w-0 flex-1 sm:ml-auto sm:w-48 sm:flex-none"><Select label="Generation" placeholder="All generations" clearable options={info.generations.map((g) => ({ value: g.id, label: g.name }))} value={generationId} onChange={(v) => set({ generationId: v })} /></div>
        <div className="min-w-0 flex-1 sm:w-40 sm:flex-none"><Select label="Program" placeholder="All programs" clearable options={info.programs.map((p) => ({ value: p.id, label: p.code }))} value={programId} onChange={(v) => set({ programId: v })} /></div>
      </div>
      <div className="relative flex min-h-0 flex-1">
        {listOpen && (
          <Panel title="Provinces" onClose={close}>
            <ol className="p-1.5">
              {ranking.map((p, i) => (
                <li key={p.code}><button type="button" onClick={() => { choose(p.code); if (!matchMedia("(min-width: 1024px)").matches) setListOpen(false); }} aria-pressed={p.code === selected} className={cn("grid min-h-11 w-full grid-cols-[1.5rem_1fr_auto] items-center gap-x-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-muted", p.code === selected && "bg-primary-soft hover:bg-primary-soft")}>
                  <span className="text-[13px] text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className="truncate"><span className="font-medium">{p.nameEn}</span> <span lang="km" className="text-[13px] text-muted-foreground">{p.nameKm}</span></span>
                  <span className="font-medium tabular-nums">{p.total === null ? HIDDEN : fmtNumber(p.total)}</span>
                  <span className="col-start-2 col-end-4 mt-1 h-1.5 rounded-full bg-muted"><span className="block h-full rounded-full bg-[var(--series-1)] transition-[width] duration-300" style={{ width: `${((p.total ?? 0) / max) * 100}%` }} /></span>
                </button></li>
              ))}
            </ol>
          </Panel>
        )}
        <section aria-label="Student map" className="relative flex min-w-0 flex-1 flex-col">
          {error ? <div className="m-auto"><ErrorState message={error.message} retry={() => void refetch()} /></div> : !data ? <Skeleton className="size-full" /> : <>
            <div className="min-h-0 flex-1"><Choropleth data={data} selected={selected} onSelect={choose} fill /></div>
            <div aria-live="polite" className="pointer-events-none z-10 m-4 rounded-xl border bg-card px-4 py-3 shadow-card md:absolute md:right-6 md:bottom-16 md:m-0 md:max-w-56">
              {chosen ? <>
                <p className="font-semibold">{chosen.nameEn} <span lang="km" className="font-normal text-muted-foreground">{chosen.nameKm}</span></p>
                <p>{chosen.total === null ? "Too few students to show" : people(chosen.total)}</p>
                {Boolean(chosen.total) && chosen.male !== null && <GenderCounts male={chosen.male} female={chosen.female!} className="mt-1" />}
              </> : <>
                <p className="text-lg font-semibold">{data.total === null ? "Too few students to show" : people(data.total)}</p>
                <p className="text-[13px] text-muted-foreground">By home province. Select one for its figures.{data.unrecorded ? ` ${fmtNumber(data.unrecorded)} have no recorded province.` : ""}</p>
              </>}
            </div>
          </>}
        </section>
      </div>
    </main>
  );
}

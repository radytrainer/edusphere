"use client";
import { SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { useUrlState } from "@/hooks/use-data";
import { useAcademicYears, useClasses, useGenerationOptions, useLocationOptions, useProgramOptions } from "@/hooks/use-reference";
import { query } from "@/lib/api";
import { FILTER_KEYS, NONE } from "@/lib/filters";
import { ADDRESS_TYPE, EMPLOYMENT, GENDER, NOT_RECORDED, options, STATUS } from "@/lib/labels";
import { useSession } from "./session";
import { FilterSelect, Select } from "./ui/combobox";
import { Button, Field, Input } from "./ui/core";
import { Dialog } from "./ui/overlay";

const withNone = (o: { value: string; label: string }[]) => [...o, { value: NONE, label: NOT_RECORDED }];
const PRIMARY = ["generationId", "programId", "provinceCode", "gender", "status"];
const EXTRA = FILTER_KEYS.filter((k) => !PRIMARY.includes(k) && k !== "q" && k !== "ids");

/** The current filters as an API query string, plus helpers. */
export function useFilters() {
  const url = useUrlState();
  const values = Object.fromEntries(FILTER_KEYS.map((k) => [k, url.get(k)]));
  const clear = () => url.set(Object.fromEntries(FILTER_KEYS.filter((k) => k !== "q").map((k) => [k, null])));
  return { ...url, values, clear, qs: (extra: Parameters<typeof query>[0] = {}) => query({ ...values, ...extra }) };
}

export function FilterBar({ hide = [] }: { hide?: string[] }) {
  const { get, set, clear, values } = useFilters(), { can } = useSession();
  const [open, setOpen] = useState(false);
  const generations = useGenerationOptions(), programs = useProgramOptions(), provinces = useLocationOptions("");
  const years = useAcademicYears().data ?? [];
  const oneGeneration = /^[0-9a-f-]{36}$/.test(get("generationId")) ? get("generationId") : null, oneProvince = /^\d\d$/.test(get("provinceCode")) ? get("provinceCode") : null;
  const classes = useClasses(open ? oneGeneration : null), districts = useLocationOptions(open ? oneProvince : null);
  const shown = (k: string) => !hide.includes(k);
  const primary = (
    <>
      {shown("generationId") && <FilterSelect label="Generation" options={generations} value={get("generationId")} onChange={(v) => set({ generationId: v, classId: null })} />}
      {shown("programId") && <FilterSelect label="Program" options={withNone(programs)} value={get("programId")} onChange={(v) => set({ programId: v })} />}
      {shown("provinceCode") && <FilterSelect label="Province" options={withNone(provinces)} value={get("provinceCode")} onChange={(v) => set({ provinceCode: v, districtCode: null })} />}
      {shown("gender") && <FilterSelect label="Gender" options={withNone(options(GENDER))} value={get("gender")} onChange={(v) => set({ gender: v })} />}
      {shown("status") && <FilterSelect label="Status" options={options(STATUS)} value={get("status")} onChange={(v) => set({ status: v })} />}
    </>
  );
  const extraCount = EXTRA.filter((k) => values[k] && shown(k)).length, any = Object.entries(values).some(([k, v]) => v && k !== "q" && shown(k));
  const mobileCount = Object.entries(values).filter(([k, v]) => v && k !== "q" && shown(k)).length;
  const range = (label: string, from: string, to: string, type: "number" | "date") => (
    <Field label={label} className="sm:col-span-2"><div className="flex items-center gap-2">
      {[from, to].map((k, i) => <Input key={k + values[k]} type={type} aria-label={`${label} ${i ? "to" : "from"}`} placeholder={i ? "To" : "From"} defaultValue={values[k]} onBlur={(e) => e.target.value !== values[k] && set({ [k]: e.target.value })} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />)}
    </div></Field>
  );
  return (
    <div className="no-print mb-4 flex flex-wrap items-center gap-2">
      <div className="hidden flex-wrap gap-2 md:flex">{primary}</div>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <SlidersHorizontal /><span className="md:hidden">Filters{mobileCount > 0 && ` (${mobileCount})`}</span><span className="hidden md:inline">More filters{extraCount > 0 && ` (${extraCount})`}</span>
      </Button>
      {any && <Button variant="ghost" onClick={clear}><X />Clear filters</Button>}
      <Dialog open={open} onOpenChange={setOpen} title="Filters" description="Results update as you choose.">
        <div className="mb-4 grid gap-2 md:hidden [&_button]:w-full [&_button]:max-w-none">{primary}</div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Province means"><Select options={options(ADDRESS_TYPE)} value={get("provinceBasis") || "PERMANENT"} onChange={(v) => set({ provinceBasis: v === "PERMANENT" ? null : v })} label="Province means" /></Field>
          <Field label="District" help={oneProvince ? undefined : "Choose one province first"}><Select clearable disabled={!oneProvince} options={districts} value={get("districtCode")} onChange={(v) => set({ districtCode: v })} placeholder="Any district" label="District" /></Field>
          {shown("classId") && <Field label="Class" help={oneGeneration ? undefined : "Choose one generation first"}><Select clearable disabled={!oneGeneration} options={(classes.data ?? []).map((c) => ({ value: c.id, label: `${c.program.code} ${c.name}`, hint: `Year ${c.generationYear.yearLevel}` }))} value={get("classId")} onChange={(v) => set({ classId: v })} placeholder="Any class" label="Class" /></Field>}
          <Field label="Academic year"><Select clearable options={years.map((y) => ({ value: y.id, label: y.name }))} value={get("academicYearId")} onChange={(v) => set({ academicYearId: v })} placeholder="Any year" label="Academic year" /></Field>
          <Field label="Study year"><Select clearable options={[1, 2, 3].map((n) => ({ value: String(n), label: `Year ${n}` }))} value={get("yearLevel")} onChange={(v) => set({ yearLevel: v })} placeholder="Any" label="Study year" /></Field>
          {can("careers.view") && <div className="flex flex-col gap-1.5 [&>button]:w-full [&>button]:max-w-none"><span className="text-[13px] font-medium">Employment</span><FilterSelect label="Outcome" options={withNone(options(EMPLOYMENT))} value={get("employment")} onChange={(v) => set({ employment: v })} /></div>}
          {range("Age", "ageMin", "ageMax", "number")}
          {range("Intake year", "intakeFrom", "intakeTo", "number")}
          {range("Admission date", "admittedFrom", "admittedTo", "date")}
        </div>
        <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={clear}>Clear all</Button><Button onClick={() => setOpen(false)}>Show results</Button></div>
      </Dialog>
    </div>
  );
}

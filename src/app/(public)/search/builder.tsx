"use client";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Select, type Option } from "@/components/ui/combobox";
import { Button, Card } from "@/components/ui/core";
import type { AskedStatus, GroupBy, Question } from "@/lib/ask";
import { EMPTY, phrase } from "@/lib/suggest";
import type { ExploreInfo } from "@/server/services/public";

const WHO: Option[] = [
  { value: "", label: "all students" }, { value: "FEMALE", label: "female students" }, { value: "MALE", label: "male students" },
  { value: "ACTIVE", label: "students studying now" }, { value: "GRADUATED", label: "graduated students" }, { value: "DROPPED_OUT", label: "students who dropped out" },
];
const BY: Option[] = ["class", "program", "province", "generation", "status"].map((b) => ({ value: b, label: b }));
type Gaps = { who: string; year: string; program: string; province: string; by: string };

/** A question made by filling the gaps in a sentence, for people who prefer choosing to typing. */
export function Builder({ info, onChange, onAsk }: { info: ExploreInfo; onChange: (text: string) => void; onAsk: (text: string) => void }) {
  const [gaps, setGaps] = useState<Gaps>({ who: "", year: String(info.generations[0]?.year ?? ""), program: "", province: "", by: "class" });
  const write = (g: Gaps) => {
    const gender = g.who === "FEMALE" || g.who === "MALE" ? g.who : null;
    const question: Question = {
      ...EMPTY, gender, status: g.who && !gender ? (g.who as AskedStatus) : null, by: g.by as GroupBy,
      years: g.year ? { kind: "generation", from: Number(g.year), to: Number(g.year), bare: false } : null,
      programs: g.program ? [g.program] : [], provinces: g.province ? [g.province] : [],
    };
    return phrase(question, info.words);
  };
  const fields: [string, string, keyof Gaps, Option[]][] = [
    ["Show", "Who", "who", WHO],
    ["of", "Generation", "year", [{ value: "", label: "every generation" }, ...info.generations.map((g) => ({ value: String(g.year), label: g.name }))]],
    ["in", "Program", "program", [{ value: "", label: "every program" }, ...info.programs.map((p) => ({ value: p.code, label: p.code, hint: p.name }))]],
    ["from", "Province", "province", [{ value: "", label: "every province" }, ...info.words.provinces.map((p) => ({ value: p.code, label: p.nameEn, hint: p.nameKm }))]],
    ["by", "Count by", "by", BY],
  ];
  return (
    <Card className="p-5 md:p-6">
      <h2 className="text-lg font-semibold">Or fill in the sentence</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map(([before, label, key, options]) => (
          <div key={key} className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-2">
            <span className="text-base text-muted-foreground">{before}</span>
            <Select label={label} options={options} value={gaps[key]} onChange={(v) => { const next = { ...gaps, [key]: v }; setGaps(next); onChange(write(next)); }} />
          </div>
        ))}
        <Button onClick={() => onAsk(write(gaps))} className="group">Show answer<ArrowRight className="transition-transform group-hover:translate-x-1" /></Button>
      </div>
    </Card>
  );
}

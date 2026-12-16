"use client";
import { ArrowDown, ArrowUp, ChevronsUpDown, Link2, Mars, Users, Venus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GENDER_SERIES } from "@/components/charts";
import { Button, Card } from "@/components/ui/core";
import { cn, fmtNumber, percent } from "@/lib/utils";
import type { Answer } from "@/server/services/public";
import { HIDDEN, people } from "../shared";

type Found = Extract<Answer, { understood: true }>;
type Focus = "MALE" | "FEMALE" | null;
const [MALE, FEMALE] = GENDER_SERIES.map((s) => s.color), NONE = "var(--series-none)";
const num = (n: number | null) => (n === null ? "–" : fmtNumber(n));

/** The answer in one sentence, before any table. */
function sentence({ whole: w, gender }: Found) {
  if (w.total === 0) return "No students found";
  if (w.total === null) return "Too few students to show a number";
  if (gender) {
    const n = gender === "MALE" ? w.male : w.female, word = gender === "MALE" ? "male" : "female";
    return n === null ? `Too few students to show how many are ${word}` : `${fmtNumber(n)} ${word} ${n === 1 ? "student" : "students"}, out of ${fmtNumber(w.total)}`;
  }
  return w.male === null ? people(w.total) : `${people(w.total)}: ${fmtNumber(w.male)} male and ${fmtNumber(w.female!)} female`;
}

/** Counts up for the eye. Screen readers get the final number only. */
function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const start = performance.now(), length = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 800;
    let frame = requestAnimationFrame(function step(now) {
      const t = length ? Math.min(1, Math.max(0, now - start) / length) : 1;
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <><span aria-hidden>{fmtNumber(shown)}</span><span className="sr-only">{fmtNumber(value)}</span></>;
}

const COLUMNS = 20;
/** One small person per student, or per percent when there are more than a hundred. */
function Crowd({ total, male, female, focus }: { total: number; male: number; female: number; focus: Focus }) {
  const each = total <= 100, size = each ? total : 100;
  const m = each ? male : Math.round((male / total) * 100), f = each ? female : Math.min(100 - m, Math.round((female / total) * 100));
  return (
    <figure className="mt-5">
      <svg viewBox={`0 0 ${COLUMNS * 16} ${Math.ceil(size / COLUMNS) * 28}`} role="img" aria-label={`${percent(male, total)}% male, ${percent(female, total)}% female`} className="w-full">
        {Array.from({ length: size }, (_, i) => {
          const who: Focus = i < m ? "MALE" : i < m + f ? "FEMALE" : null;
          return (
            <g key={i} transform={`translate(${(i % COLUMNS) * 16 + 8} ${Math.floor(i / COLUMNS) * 28})`}>
              <g className="pop" style={{ animationDelay: `${150 + i * 7}ms` }}>
                <g fill={who === "MALE" ? MALE : who === "FEMALE" ? FEMALE : NONE} opacity={focus && who !== focus ? 0.2 : 1} className="transition-opacity duration-300">
                  <circle cx="0" cy="5" r="3.6" />
                  <path d={who === "FEMALE" ? "M-3 10H3L6 19H2.5V24H-2.5V19H-6Z" : "M-5 12Q-5 10 -3 10H3Q5 10 5 12V18H2.5V24H-2.5V18H-5Z"} />
                </g>
              </g>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 text-[13px] text-muted-foreground">{each ? "Each figure is one student." : "Each figure is 1% of these students."}</figcaption>
    </figure>
  );
}

type SortKey = "label" | "male" | "female" | "total";
function Breakdown({ answer, focus }: { answer: Found; focus: Focus }) {
  const { rows, by } = answer, [sort, setSort] = useState<{ key: SortKey; up: boolean } | null>(null);
  const max = Math.max(1, ...rows.map((r) => r.total ?? 0));
  // Hidden groups stay last, so sorting does not tell their size.
  const sorted = sort ? [...rows].sort((a, b) => Number(a.few) - Number(b.few) || (a.few ? 0 : (sort.up ? 1 : -1) * (sort.key === "label" ? a.label.localeCompare(b.label, "en", { numeric: true }) : (a[sort.key] ?? -1) - (b[sort.key] ?? -1)))) : rows;
  const head = (key: SortKey, label: string) => {
    const on = sort?.key === key, first = key === "label", Icon = !on ? ChevronsUpDown : sort.up ? ArrowUp : ArrowDown;
    return (
      <th scope="col" aria-sort={on ? (sort.up ? "ascending" : "descending") : undefined} className={cn("font-medium", first ? "pl-4 text-left md:pl-5" : "pr-3 text-right last:pr-4 md:pr-4 md:last:pr-5")}>
        <button type="button" onClick={() => setSort(!on ? { key, up: first } : sort.up === first ? { key, up: !first } : null)} className={cn("inline-flex h-11 items-center gap-1 hover:text-foreground", first && "capitalize", on && "text-foreground")}>{label}<Icon className="size-3.5" aria-hidden /></button>
      </th>
    );
  };
  const tone = (who: Focus) => cn("pr-3 text-right transition-opacity md:pr-4", focus && focus !== who && "opacity-50", focus === who && "font-semibold");
  return (
    <Card className="rise min-w-0 overflow-hidden" style={{ animationDelay: "120ms" }}>
      <table className="w-full">
        <caption className="sr-only">Students by {by}</caption>
        <thead className="text-[13px] text-muted-foreground"><tr className="border-b">{head("label", by!)}{head("male", "Male")}{head("female", "Female")}{head("total", "Total")}</tr></thead>
        <tbody>{sorted.map((r, i) => {
          const parts = r.male === null ? [[1, NONE, null]] as const : [[r.male, MALE, "MALE"], [r.female!, FEMALE, "FEMALE"], [r.total! - r.male - r.female!, NONE, null]] as const;
          return (
            <tr key={r.label} className="border-b transition-colors last:border-0 hover:bg-muted/60">
              <th scope="row" className="w-full py-3 pr-3 pl-4 text-left font-medium md:pl-5">
                {r.label}
                {r.total !== null && (
                  <span aria-hidden className="mt-2 block rounded-full bg-muted"><span className="grow-x flex h-2.5 gap-0.5 overflow-hidden rounded-full" style={{ width: `${(r.total / max) * 100}%`, animationDelay: `${200 + Math.min(i, 14) * 50}ms` }}>
                    {parts.map(([n, color, who]) => n > 0 && <span key={color} className={cn("transition-opacity duration-300", focus && who !== focus && "opacity-25")} style={{ flexGrow: n, background: color }} />)}
                  </span></span>
                )}
              </th>
              {r.few ? <td colSpan={3} className="pr-4 text-right md:pr-5">{HIDDEN}</td> : <>
                <td className={tone("MALE")}>{num(r.male)}</td><td className={tone("FEMALE")}>{num(r.female)}</td><td className="pr-4 text-right text-base font-semibold md:pr-5">{num(r.total)}</td>
              </>}
            </tr>
          );
        })}</tbody>
      </table>
    </Card>
  );
}

async function share() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    toast.success("Link copied");
  } catch {
    toast.error("The link could not be copied. Copy it from the address bar.");
  }
}

export function Result({ answer, onSwitch, onAsk }: { answer: Found; onSwitch: (as: string) => void; onAsk: (q: string) => void }) {
  const { whole, rows, by, notes, other, unknown, scope, next } = answer, [focus, setFocus] = useState<Focus>(answer.gender);
  const rest = whole.male === null ? 0 : whole.total! - whole.male - whole.female!, table = Boolean(by && rows.length);
  const figures = [["Male", whole.male, "MALE", Mars, MALE], ["Female", whole.female, "FEMALE", Venus, FEMALE]] as const;
  return (
    <section aria-label="Answer" className="grid gap-4">
      <div className={cn("grid items-start gap-4", table && "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]")}>
        <Card className={cn("rise p-5 md:p-6", !table && "mx-auto w-full max-w-2xl")}>
          <div className="flex items-start justify-between gap-3">
            <ul className="flex flex-wrap gap-1.5">{scope.map((s) => <li key={s} className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[13px] font-medium text-primary dark:text-ring">{s}</li>)}</ul>
            <Button variant="ghost" size="icon" aria-label="Copy a link to this answer" title="Copy a link to this answer" onClick={() => void share()} className="-mt-2 -mr-2 shrink-0 text-muted-foreground"><Link2 /></Button>
          </div>
          <h2 className="mt-2 text-xl font-semibold text-balance md:text-2xl">{sentence(answer)}</h2>
          {whole.total !== null && whole.total > 0 && (
            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-muted p-3"><p className="flex items-center gap-1.5 text-[13px] text-muted-foreground"><Users className="size-4" aria-hidden />Total</p><p className="mt-1 text-2xl font-semibold tabular-nums md:text-3xl"><CountUp value={whole.total} /></p></div>
              {figures.map(([label, n, key, Icon, color]) => (
                <button key={key} type="button" disabled={n === null} aria-pressed={focus === key} title={n === null ? undefined : `Highlight ${label.toLowerCase()} students`} onClick={() => setFocus(focus === key ? null : key)} style={focus === key ? { borderColor: color } : undefined}
                  className={cn("rounded-xl border p-3 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:border-input", focus === key && "bg-muted")}>
                  <span className="flex items-center gap-1 text-[13px] text-muted-foreground"><Icon className="size-4" strokeWidth={2.5} style={{ color }} aria-hidden />{label}</span>
                  <span className="mt-1 block text-2xl font-semibold tabular-nums md:text-3xl">{n === null ? "–" : <CountUp value={n} />}</span>
                  {n !== null && <span className="text-[13px] text-muted-foreground tabular-nums">{percent(n, whole.total!)}%</span>}
                </button>
              ))}
            </div>
          )}
          {whole.total !== null && whole.total > 0 && whole.male !== null && <Crowd total={whole.total} male={whole.male} female={whole.female!} focus={focus} />}
          {rest > 0 && <p className="mt-2 text-[13px] text-muted-foreground">The total includes {people(rest)} with another gender or none recorded.</p>}
          {other && <p className="mt-4 border-t pt-3">Did you mean something else? <Button variant="link" size="inline" onClick={() => onSwitch(other.as)} className="dark:text-ring">{other.label}</Button></p>}
          {unknown.length > 0 && <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-[13px] text-warning">These words were not understood and were left out: <strong className="font-medium">{unknown.join(", ")}</strong></p>}
          {notes.length > 0 && <ul className="mt-3 grid gap-1 text-[13px] text-muted-foreground">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </Card>
        {table && <Breakdown answer={answer} focus={focus} />}
      </div>
      <nav aria-label="Next questions" className="rise flex flex-wrap items-center gap-2" style={{ animationDelay: "250ms" }}>
        <span className="mr-1 font-medium">Ask next</span>
        {next.map((n) => <button key={n.q} type="button" onClick={() => onAsk(n.q)} className="min-h-11 rounded-full border bg-card px-4 transition hover:-translate-y-0.5 hover:border-primary md:min-h-9">{n.label}</button>)}
      </nav>
    </section>
  );
}

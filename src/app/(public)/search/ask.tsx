"use client";
import { ArrowUpRight, GraduationCap, MapPinned, MessageCircleQuestion, School, UsersRound } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { Card, ErrorState, Skeleton } from "@/components/ui/core";
import { useApi, useUrlState } from "@/hooks/use-data";
import { query } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Answer, ExploreInfo } from "@/server/services/public";
import { Builder } from "./builder";
import { NoAnswer } from "./no-answer";
import { Result } from "./result";
import { SearchBox } from "./search-box";
import { Students } from "./students";

const iconFor = (q: string) => (/class/.test(q) ? School : /province/.test(q) ? MapPinned : /now/.test(q) ? UsersRound : /generation/.test(q) ? GraduationCap : MessageCircleQuestion);
const clamp = (n: number) => String(Math.max(-1, Math.min(1, n)));

export function Ask({ info }: { info: ExploreInfo }) {
  const { get, set } = useUrlState(), q = get("q"), as = get("as"), answered = Boolean(q);
  const [text, setText] = useState(q), [years] = useState(() => info.generations.map((g) => g.year)), hero = useRef<HTMLDivElement>(null), page = useRef<HTMLElement>(null);
  const { data, error, isFetching, isPlaceholderData, refetch } = useApi<Answer>(q ? `/public/ask${query({ q, as })}` : null);
  const go = (question: string) => {
    const next = question.trim();
    setText(next);
    if (next && next === q) void refetch(); else set({ q: next || null, as: null });
    page.current?.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  // The students look at the pointer. Set on the element, so moving the mouse renders nothing again.
  const look = (e: PointerEvent) => {
    const box = hero.current?.getBoundingClientRect();
    if (!box || e.pointerType === "touch") return;
    hero.current!.style.setProperty("--look-x", clamp(((e.clientX - box.left) / box.width) * 2 - 1));
    hero.current!.style.setProperty("--look-y", clamp(((e.clientY - box.top) / box.height) * 2 - 1.6));
  };
  return (
    <main ref={page} className="min-h-0 flex-1 overflow-y-auto" onPointerMove={look}>
      <div ref={hero} className="krama relative z-10 px-4 text-center text-white md:px-6">
        <div className={cn("mx-auto max-w-3xl transition-[padding] duration-500", answered ? "pt-6 md:pt-8" : "pt-10 md:pt-16")}>
          <h1 className={cn("font-semibold tracking-tight text-balance", answered ? "sr-only" : "text-3xl md:text-5xl")}>Get to know our students</h1>
          <div className={answered ? undefined : "mt-6 md:mt-8"}><SearchBox text={text} onText={setText} onAsk={go} examples={info.examples} words={info.words} years={years} busy={answered && isFetching} /></div>
        </div>
        <Students puzzled={answered && data?.understood === false} key={answered && data && !isPlaceholderData ? JSON.stringify(data) : "start"} cheer={answered && data?.understood} className={cn("mx-auto w-full", answered ? "mt-2 max-w-64 md:max-w-80" : "mt-8 max-w-2xl md:mt-12")} />
      </div>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 md:px-6 md:py-10">
        <div aria-live="polite" className={cn("transition-opacity empty:hidden", answered && isPlaceholderData && "opacity-50")}>
          {!q ? null : error ? <Card><ErrorState message={error.message} retry={() => void refetch()} /></Card> : !data ? <div className="grid gap-4 lg:grid-cols-[5fr_7fr]"><Skeleton className="h-96" /><Skeleton className="h-96" /></div> : data.understood ? <Result key={JSON.stringify(data)} answer={data} onSwitch={(v) => set({ as: v })} onAsk={go} /> : <NoAnswer key={q} reason={data.reason} unknown={data.unknown} examples={info.examples} onAsk={go} />}
        </div>
        <Builder info={info} onChange={setText} onAsk={go} />
        {/* The "no answer" message already offers examples. */}
        <section aria-labelledby="examples" hidden={answered && data?.understood === false}>
          <h2 id="examples" className="text-lg font-semibold">Try one of these</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {info.examples.map((x, i) => {
              const Icon = iconFor(x);
              return (
                <li key={x} className="rise" style={{ animationDelay: `${i * 60}ms` }}>
                  <button type="button" onClick={() => go(x)} className="group flex h-full w-full items-center gap-3 rounded-xl border bg-card p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:border-primary">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary dark:text-ring"><Icon className="size-5" aria-hidden /></span>
                    <span lang={/[\u1780-\u17ff]/.test(x) ? "km" : undefined} className="flex-1 font-medium">{x}</span>
                    <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </main>
  );
}

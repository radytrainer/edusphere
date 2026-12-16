"use client";
import { CornerDownLeft, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/core";
import { understand, type Vocabulary } from "@/lib/ask";
import { labels, suggest } from "@/lib/suggest";
import { cn } from "@/lib/utils";

/** Types example questions into the empty box, one after another. */
function useTyped(examples: string[], active: boolean) {
  const [shown, setShown] = useState(examples[0]);
  useEffect(() => {
    if (!active || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let example = 0, length = examples[0].length, wait = 30;
    const timer = setInterval(() => {
      if (wait-- > 0) return;
      if (length >= examples[example].length) { example = (example + 1) % examples.length; length = 0; }
      setShown(examples[example].slice(0, ++length));
      if (length === examples[example].length) wait = 40;
    }, 55);
    return () => clearInterval(timer);
  }, [examples, active]);
  return shown;
}

type Props = { text: string; onText: (t: string) => void; onAsk: (t: string) => void; examples: string[]; words: Vocabulary; years: number[]; busy: boolean };

export function SearchBox({ text, onText, onAsk, examples, words, years, busy }: Props) {
  const [open, setOpen] = useState(false), [active, setActive] = useState(-1), input = useRef<HTMLInputElement>(null);
  const placeholder = useTyped(examples, !text), list = open ? suggest(text, words, years) : [], question = understand(text, words), known = question.reason ? [] : labels(question, words);
  // A keyboard would cover half of a phone screen, so only larger devices start in the box.
  useEffect(() => { if (matchMedia("(hover: hover) and (min-width: 768px)").matches) input.current?.focus({ preventScroll: true }); }, []);
  const change = (t: string) => { onText(t); setOpen(true); setActive(-1); };
  const pick = (t: string) => { change(`${t} `); input.current?.focus(); };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape" && open) { e.preventDefault(); setOpen(false); }
    if (!list.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((active + (e.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + list.length) % list.length);
    }
    if (list[active] && (e.key === "Enter" || e.key === "Tab")) { e.preventDefault(); pick(list[active].text); }
  };
  return (
    <div className="text-left">
      <form role="search" onSubmit={(e) => { e.preventDefault(); setOpen(false); onAsk(text); }} className="relative">
        <div className="flex items-center gap-1 rounded-2xl bg-card p-2 pl-4 text-foreground shadow-xl ring-4 ring-white/15 transition-shadow focus-within:ring-white/40">
          <Search className="mr-1 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <input ref={input} type="text" enterKeyHint="search" autoComplete="off" spellCheck={false} maxLength={300} role="combobox" aria-label="Your question" aria-expanded={list.length > 0} aria-controls="suggestions" aria-autocomplete="list"
            aria-activedescendant={list[active] ? `suggestion-${active}` : undefined} value={text} placeholder={placeholder} onChange={(e) => change(e.target.value)} onKeyDown={keys} onBlur={() => setOpen(false)}
            className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-lg" />
          {text && <button type="button" aria-label="Clear question" onClick={() => { change(""); input.current?.focus(); }} className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"><X className="size-4" /></button>}
          <Button type="submit" loading={busy} className="h-11 rounded-xl px-5 md:h-11 md:px-6">Ask</Button>
        </div>
        <ul id="suggestions" role="listbox" aria-label="Suggestions" hidden={!list.length} className="absolute inset-x-0 top-full z-20 mt-2 max-h-80 overflow-y-auto rounded-2xl border bg-card p-1.5 text-foreground shadow-xl">
          {list.map((s, i) => (
            <li key={s.text} id={`suggestion-${i}`} role="option" aria-selected={i === active} onPointerMove={() => setActive(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(s.text)} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3", i === active && "bg-muted")}>
              {i === active ? <CornerDownLeft className="size-4 shrink-0 text-primary dark:text-ring" aria-hidden /> : <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
              <span className="flex min-w-0 flex-1 gap-1"><span className="truncate text-muted-foreground empty:hidden">{s.text.slice(0, -s.add.length).trimEnd()}</span><strong className="shrink-0 font-semibold">{s.add}</strong></span>
              <span className="hidden max-w-[40%] shrink-0 truncate sm:block text-[13px] text-muted-foreground">{s.hint}</span>
            </li>
          ))}
        </ul>
      </form>
      <p className="mt-3 flex min-h-7 flex-wrap items-center justify-center gap-1.5 text-center text-[13px] text-white/85">
        {known.length ? <><span className="mr-1">Understood:</span>{known.map((k) => <span key={k} className="pop rounded-full bg-white px-2.5 py-0.5 font-medium text-[#14367f]">{k}</span>)}</> : "Ask in English or Khmer. You get totals only, never names."}
      </p>
    </div>
  );
}

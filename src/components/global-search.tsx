"use client";
import { Command } from "cmdk";
import { ArrowRight, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog as D } from "radix-ui";
import { useEffect, useState } from "react";
import { useApi } from "@/hooks/use-data";
import { query } from "@/lib/api";

type Result = { total: number; students: { id: string; code: string; name: string; nameKm: string; detail: string }[]; links: { type: string; label: string; href: string }[] };
const item = "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 data-[selected=true]:bg-muted";

export function GlobalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const router = useRouter(), [text, setText] = useState(""), [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 200); return () => clearTimeout(t); }, [text]);
  const { data, isFetching, error } = useApi<Result>(q.length > 1 ? `/search${query({ q })}` : null);
  const go = (href: string) => { onOpenChange(false); setText(""); router.push(href); };
  const ready = data && q.length > 1;
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <D.Content aria-describedby="" className="fixed inset-x-2 top-2 z-50 mx-auto max-w-xl overflow-hidden rounded-2xl border bg-card shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 md:top-[12vh]">
          <D.Title className="sr-only">Search</D.Title>
          <Command shouldFilter={false} loop>
            <div className="flex items-center gap-2.5 border-b px-4"><Search className="size-4 text-muted-foreground" aria-hidden /><Command.Input value={text} onValueChange={setText} placeholder="Name, code, phone, email, province, class…" className="h-13 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground" /></div>
            <Command.List className="max-h-[65dvh] overflow-y-auto p-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground">
              {!ready && <p className="px-3 py-8 text-center text-muted-foreground">{error ? error.message : isFetching ? "Searching…" : "Type at least two characters, in Khmer or English."}</p>}
              {ready && !data.students.length && !data.links.length && <p className="px-3 py-8 text-center text-muted-foreground">Nothing matches “{q}”. Try a shorter spelling or the student code.</p>}
              {ready && data.students.length > 0 && (
                <Command.Group heading="Students">
                  {data.students.map((s) => (
                    <Command.Item key={s.id} value={s.id} onSelect={() => go(`/students/${s.id}`)} className={item}>
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.name || <span lang="km">{s.nameKm}</span>} {s.name && s.nameKm && <span lang="km" className="font-normal text-muted-foreground">{s.nameKm}</span>}</span><span className="block truncate text-[13px] text-muted-foreground">{s.detail}</span></span>
                      <span className="text-[13px] text-muted-foreground tabular-nums">{s.code}</span>
                    </Command.Item>
                  ))}
                  {data.total > data.students.length && <Command.Item value="all" onSelect={() => go(`/students${query({ q })}`)} className={`${item} font-medium text-primary dark:text-ring`}>See all {data.total} students<ArrowRight className="size-4" /></Command.Item>}
                </Command.Group>
              )}
              {ready && data.links.length > 0 && (
                <Command.Group heading="Go to">
                  {data.links.map((l) => <Command.Item key={l.href} value={l.href} onSelect={() => go(l.href)} className={item}><span className="min-w-0 flex-1 truncate">{l.label}</span><span className="text-[13px] text-muted-foreground">{l.type}</span></Command.Item>)}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

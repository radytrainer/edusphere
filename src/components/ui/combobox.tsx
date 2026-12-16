"use client";
import { Command } from "cmdk";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./overlay";

export type Option = { value: string; label: string; hint?: string };

/** cmdk ranks by letters in order, which is noisy for names. Plain substring match works in Khmer and Latin. */
const filter = (value: string, search: string, keywords?: string[]) => {
  const hay = [value, ...(keywords ?? [])].join(" ").toLowerCase();
  return search.toLowerCase().split(/\s+/).every((t) => hay.includes(t)) ? 1 : 0;
};

function Options({ options, isSelected, onPick, placeholder, footer }: { options: Option[]; isSelected: (v: string) => boolean; onPick: (v: string) => void; placeholder: string; footer?: ReactNode }) {
  return (
    <Command filter={filter} className="flex max-h-80 flex-col">
      {options.length > 7 && <Command.Input autoFocus placeholder={placeholder} className="h-11 shrink-0 border-b bg-transparent px-3 text-base outline-none placeholder:text-muted-foreground md:h-10 md:text-sm" />}
      <Command.List className="overflow-y-auto overscroll-contain p-1">
        <Command.Empty className="px-3 py-6 text-center text-muted-foreground">No matches</Command.Empty>
        {options.map((o) => (
          <Command.Item key={o.value} value={o.value} keywords={[o.label, o.hint ?? ""]} onSelect={() => onPick(o.value)}
            className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1 data-[selected=true]:bg-muted md:min-h-8">
            <Check className={cn("size-4 shrink-0 text-primary", !isSelected(o.value) && "invisible")} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{o.label}</span>
            {o.hint && <span className="shrink-0 text-[13px] text-muted-foreground">{o.hint}</span>}
          </Command.Item>
        ))}
      </Command.List>
      {footer}
    </Command>
  );
}
const trigger = "flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-base transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60 aria-invalid:border-danger md:h-9 md:text-sm";

type SelectProps = { id?: string; options: Option[]; value: string | null | undefined; onChange: (v: string) => void; placeholder?: string; disabled?: boolean; clearable?: boolean; invalid?: boolean; label?: string };
/** Searchable single select. Clearing sends "". */
export function Select({ id, options, value, onChange, placeholder = "Select…", disabled, clearable, invalid, label }: SelectProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <div className="relative min-w-0">
        <PopoverTrigger asChild>
          <button id={id} type="button" role="combobox" aria-expanded={open} aria-label={label} aria-invalid={invalid || undefined} disabled={disabled} className={trigger}>
            <span className={cn("truncate", !selected && "text-muted-foreground", clearable && selected && "pr-6")}>{selected?.label ?? placeholder}</span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </PopoverTrigger>
        {clearable && selected && !disabled && (
          <button type="button" aria-label={`Clear ${label ?? "selection"}`} onClick={() => onChange("")} className="absolute inset-y-0 right-7 my-auto flex size-7 items-center justify-center rounded text-muted-foreground hover:text-foreground"><X className="size-3.5" /></button>
        )}
      </div>
      <PopoverContent className="w-[max(var(--radix-popover-trigger-width),13rem)] max-w-[calc(100vw-1rem)]">
        <Options options={options} placeholder="Search…" isSelected={(v) => v === value} onPick={(v) => { onChange(v); setOpen(false); }} />
      </PopoverContent>
    </Popover>
  );
}

/** Multi-select used as a filter. Values are comma-separated, the way they appear in the URL. */
export function FilterSelect({ label, options, value, onChange, className }: { label: string; options: Option[]; value: string; onChange: (v: string) => void; className?: string }) {
  const chosen = value ? value.split(",") : [];
  const names = chosen.map((v) => options.find((o) => o.value === v)?.label ?? "…");
  const toggle = (v: string) => onChange((chosen.includes(v) ? chosen.filter((c) => c !== v) : [...chosen, v]).join(","));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={cn(trigger, "w-auto max-w-64", chosen.length > 0 && "border-primary bg-primary-soft hover:bg-primary-soft", className)}>
          <span className="truncate">{chosen.length ? <><span className="text-muted-foreground">{label}: </span>{names[0]}{names.length > 1 && ` +${names.length - 1}`}</> : label}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 max-w-[calc(100vw-1rem)]">
        <Options options={options} placeholder={`Search ${label.toLowerCase()}…`} isSelected={(v) => chosen.includes(v)} onPick={toggle}
          footer={chosen.length > 0 && <button type="button" onClick={() => onChange("")} className="h-10 w-full shrink-0 border-t text-[13px] font-medium text-primary hover:bg-muted dark:text-ring">Clear {label.toLowerCase()}</button>} />
      </PopoverContent>
    </Popover>
  );
}

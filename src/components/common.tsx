"use client";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { animate, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAction } from "@/hooks/use-data";
import { downloadFile } from "@/lib/api";
import { STATUS, type StatusKey } from "@/lib/labels";
import { cn, fmtNumber, nameEn, nameKm } from "@/lib/utils";
import { Badge, Button, type Tone } from "./ui/core";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "./ui/overlay";

export type Crumb = { label: string; href?: string };
export function PageHeader({ title, description, crumbs, actions }: { title: ReactNode; description?: ReactNode; crumbs?: Crumb[]; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {crumbs && (
          <nav aria-label="Breadcrumb" className="no-print mb-1"><ol className="flex flex-wrap items-center gap-1 text-[13px] text-muted-foreground">
            {crumbs.map((c, i) => <li key={c.label} className="flex items-center gap-1">{i > 0 && <ChevronRight className="size-3.5" aria-hidden />}{c.href ? <Link href={c.href} className="hover:text-foreground hover:underline">{c.label}</Link> : <span aria-current="page">{c.label}</span>}</li>)}
          </ol></nav>
        )}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-0.5 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_TONE: Record<StatusKey, Tone> = { APPLICANT: "neutral", SELECTED: "indigo", ACTIVE: "blue", GRADUATED: "green", DROPPED_OUT: "red", SUSPENDED: "orange", TRANSFERRED: "neutral", WITHDRAWN: "orange" };
export const StatusBadge = ({ status }: { status: StatusKey }) => <Badge tone={STATUS_TONE[status]}>{STATUS[status]}</Badge>;

type Names = Parameters<typeof nameEn>[0];
export function StudentName({ student, href, code }: { student: Names; href?: string; code?: string }) {
  const en = nameEn(student), km = nameKm(student);
  const main = en || <span lang="km">{km}</span>;
  return (
    <span className="block min-w-0">
      {href ? <Link href={href} className="font-medium underline-offset-4 hover:text-primary hover:underline dark:hover:text-ring">{main}</Link> : <span className="font-medium">{main}</span>}
      <span className="block truncate text-[13px] text-muted-foreground">{code && <span className="tabular-nums">{code}</span>}{code && en && km && " · "}{en && km && <span lang="km">{km}</span>}</span>
    </span>
  );
}
export function Avatar({ id, student, hasPhoto, className, version }: { id: string; student: Names; hasPhoto: boolean; className?: string; version?: string }) {
  const text = (nameEn(student) || nameKm(student)).split(" ").slice(0, 2).map((w) => [...w][0]).join("").toUpperCase();
  const box = cn("size-9 shrink-0 rounded-full", className);
  // Served by an authenticated route, so the image optimizer cannot fetch it.
  return hasPhoto ? <img src={`/api/students/${id}/photo${version ? `?v=${version}` : ""}`} alt="" className={cn(box, "object-cover")} /> : <span aria-hidden className={cn(box, "flex items-center justify-center bg-info-soft text-xs font-semibold text-info")}>{text}</span>;
}

/** Counts up once on first load, then jumps to new values after filtering. */
export function Counter({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null), from = useRef(0), reduced = useReducedMotion();
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (reduced) { node.textContent = fmtNumber(value); return; }
    const controls = animate(from.current, value, { duration: 0.6, ease: "easeOut", onUpdate: (v) => { node.textContent = fmtNumber(Math.round(v)); } });
    from.current = value;
    return () => controls.stop();
  }, [value, reduced]);
  return <span ref={ref} className="tabular-nums">{fmtNumber(value)}</span>;
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-[13px] text-muted-foreground md:px-5">
      <span className="tabular-nums">{total ? `${fmtNumber((page - 1) * pageSize + 1)}–${fmtNumber(Math.min(page * pageSize, total))} of ${fmtNumber(total)}` : "0 results"}</span>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft /></Button>
          <span className="tabular-nums">Page {page} of {pages}</span>
          <Button variant="ghost" size="icon" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight /></Button>
        </div>
      )}
    </div>
  );
}

/** `path` is an API path that accepts `format`. */
export function ExportMenu({ path, label = "Export" }: { path: string; label?: string }) {
  const { run, pending } = useAction();
  const go = (format: string) => void run(() => downloadFile(`${path}${path.includes("?") ? "&" : "?"}format=${format}`), "Download ready");
  return (
    <Menu>
      <MenuTrigger asChild><Button variant="outline" loading={pending}>{!pending && <Download />}{label}</Button></MenuTrigger>
      <MenuContent><MenuItem onSelect={() => go("xlsx")}>Excel (.xlsx)</MenuItem><MenuItem onSelect={() => go("csv")}>CSV</MenuItem><MenuItem onSelect={() => go("pdf")}>PDF</MenuItem></MenuContent>
    </Menu>
  );
}

/** Label and value pairs. Empty values read "–". */
export function Details({ items, className }: { items: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid gap-x-8 gap-y-3.5 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {items.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[13px] text-muted-foreground">{label}</dt><dd className="font-medium break-words whitespace-pre-line">{value === null || value === undefined || value === "" ? "–" : value}</dd></div>)}
    </dl>
  );
}

export type TableColumn<T> = { key: string; label: ReactNode; cell: (row: T) => ReactNode; numeric?: boolean; sort?: string; className?: string };
/** A table from `lg` up. On phones and tablets each row becomes a card, so nothing scrolls sideways. */
export function DataTable<T>({ columns, rows, rowKey, card, sort, onSort }: { columns: TableColumn<T>[]; rows: T[]; rowKey: (row: T) => string; card?: (row: T) => ReactNode; sort?: string; onSort?: (s: string) => void }) {
  const [sortKey, dir] = (sort ?? "").split(":");
  return (
    <>
      {card && <ul className="divide-y border-t lg:hidden">{rows.map((r) => <li key={rowKey(r)} className="px-4 py-3">{card(r)}</li>)}</ul>}
      {/* `relative` keeps visually hidden labels inside the scroll area. */}
      <div className={cn("relative overflow-x-auto border-t", card && "hidden lg:block")}>
        <table className="w-full text-left">
          <thead><tr className="border-b bg-background/60 text-[13px] text-muted-foreground">
            {columns.map((c) => (
              <th key={c.key} scope="col" aria-sort={c.sort && c.sort === sortKey ? (dir === "asc" ? "ascending" : "descending") : undefined} className={cn("h-10 px-3 font-medium whitespace-nowrap first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5", c.numeric && "text-right", c.className)}>
                {c.sort && onSort ? <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => onSort(`${c.sort}:${c.sort === sortKey && dir === "asc" ? "desc" : "asc"}`)}>{c.label}<span aria-hidden className={cn(c.sort !== sortKey && "invisible")}>{dir === "asc" ? "↑" : "↓"}</span></button> : c.label}
              </th>
            ))}
          </tr></thead>
          <tbody>{rows.map((r) => <tr key={rowKey(r)} className="border-b transition-colors last:border-0 hover:bg-muted/50">{columns.map((c) => <td key={c.key} className={cn("px-3 py-2.5 align-middle first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5", c.numeric && "text-right", c.className)}>{c.cell(r)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

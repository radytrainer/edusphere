"use client";
import { KeyRound, LogOut, Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { NAV, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { GlobalSearch } from "./global-search";
import { Logo } from "./logo";
import { useSession } from "./session";
import { ThemeMenu } from "./theme-menu";
import { Button } from "./ui/core";
import { Dialog, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Tooltip } from "./ui/overlay";

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export function AppShell({ children, initiallyCollapsed }: { children: ReactNode; initiallyCollapsed: boolean }) {
  const pathname = usePathname(), { user, can } = useSession();
  const [collapsed, setCollapsed] = useState(initiallyCollapsed), [more, setMore] = useState(false), [search, setSearch] = useState(false);
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(...i.needs)) })).filter((g) => g.items.length);
  const all = groups.flatMap((g) => g.items);
  const isActive = (i: NavItem) => pathname === i.href || pathname.startsWith(`${i.href}/`) || (i.href === "/programs" && pathname.startsWith("/classes/"));
  const bottom = ["/dashboard", "/students", "/map", "/reports"].flatMap((h) => all.find((i) => i.href === h) ?? []);
  const canSearch = can("students.view_all", "students.view_assigned");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && canSearch) { e.preventDefault(); setSearch(true); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canSearch]);
  const toggle = () => setCollapsed((c) => { document.cookie = `sidebar=${c ? "open" : "collapsed"}; path=/; max-age=31536000; samesite=lax`; return !c; });

  return (
    <div className="min-h-dvh md:flex">
      <a href="#main" className="sr-only z-50 rounded bg-card p-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <aside className={cn("no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-card transition-[width] duration-200 md:flex", collapsed ? "w-16" : "w-60")}>
        <Link href="/dashboard" className="flex h-14 items-center gap-2.5 px-4"><Logo />{!collapsed && <span className="text-base font-semibold">EduSphere</span>}</Link>
        <nav aria-label="Main" className="flex-1 overflow-x-hidden overflow-y-auto px-2.5 py-2">
          {groups.map((g) => (
            <div key={g.group} className="mb-4">
              {collapsed ? <div className="mx-2 mb-2 border-t first:hidden" /> : <p className="px-2.5 pb-1 text-xs text-muted-foreground">{g.group}</p>}
              {g.items.map((i) => {
                const link = (
                  <Link key={i.href} href={i.href} aria-current={isActive(i) ? "page" : undefined} aria-label={collapsed ? i.label : undefined}
                    className={cn("flex h-9 items-center gap-3 rounded-lg px-2.5 font-medium whitespace-nowrap transition-colors", isActive(i) ? "bg-primary-soft text-primary dark:text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                    <i.icon className="size-[18px] shrink-0" aria-hidden />{!collapsed && i.label}
                  </Link>
                );
                return collapsed ? <Tooltip key={i.href} label={i.label} side="right">{link}</Tooltip> : link;
              })}
            </div>
          ))}
        </nav>
        <div className="border-t p-2.5">
          <button type="button" onClick={toggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            {collapsed ? <PanelLeftOpen className="size-[18px] shrink-0" /> : <><PanelLeftClose className="size-[18px] shrink-0" />Collapse</>}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-4 md:px-6">
          <Link href="/dashboard" className="md:hidden" aria-label="EduSphere dashboard"><Logo /></Link>
          {canSearch && (
            <button type="button" onClick={() => setSearch(true)} className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border bg-background px-3 text-muted-foreground transition-colors hover:border-input md:h-9 md:max-w-sm">
              <Search className="size-4 shrink-0" aria-hidden /><span className="truncate">Search students…</span><kbd className="ml-auto hidden font-sans text-xs md:block">Ctrl K</kbd>
            </button>
          )}
          <div className="ml-auto flex items-center gap-1">
            <ThemeMenu />
            <Menu>
              <MenuTrigger asChild><button type="button" aria-label="Account" className="flex size-11 items-center justify-center md:size-9"><span className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">{initials(user.name)}</span></button></MenuTrigger>
              <MenuContent className="w-56">
                <MenuLabel><span className="block truncate text-sm font-medium text-foreground">{user.name}</span><span className="block truncate">{user.email}</span><span className="block">{user.role}</span></MenuLabel>
                <MenuSeparator />
                <MenuItem asChild><Link href="/change-password"><KeyRound />Change password</Link></MenuItem>
                <MenuItem onSelect={() => void api("/auth/logout", { method: "POST" }).finally(() => window.location.assign("/login"))}><LogOut />Sign out</MenuItem>
              </MenuContent>
            </Menu>
          </div>
        </header>
        <main id="main" className="print-area mx-auto w-full max-w-[1400px] flex-1 px-4 pt-5 pb-28 md:px-6 md:pb-10">{children}</main>
      </div>

      <nav aria-label="Quick navigation" className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {bottom.map((i) => (
          <Link key={i.href} href={i.href} aria-current={isActive(i) ? "page" : undefined} className={cn("flex h-15 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", isActive(i) ? "text-primary dark:text-ring" : "text-muted-foreground")}>
            <i.icon className="size-5" aria-hidden />{i.label.replace("Student map", "Map")}
          </Link>
        ))}
        <button type="button" onClick={() => setMore(true)} className="flex h-15 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground"><MenuIcon className="size-5" aria-hidden />More</button>
      </nav>
      <Dialog open={more} onOpenChange={setMore} title="Menu">
        <nav aria-label="All pages" className="grid grid-cols-2 gap-2">
          {all.map((i) => (
            <Link key={i.href} href={i.href} onClick={() => setMore(false)} aria-current={isActive(i) ? "page" : undefined} className={cn("flex min-h-12 items-center gap-2.5 rounded-lg border px-3 py-2 font-medium", isActive(i) && "border-primary bg-primary-soft")}>
              <i.icon className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />{i.label}
            </Link>
          ))}
        </nav>
      </Dialog>
      {canSearch && <GlobalSearch open={search} onOpenChange={setSearch} />}
    </div>
  );
}

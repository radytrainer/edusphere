"use client";
import { Map, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";
import { ThemeMenu } from "@/components/theme-menu";
import { Button } from "@/components/ui/core";
import { cn } from "@/lib/utils";

const PAGES = [{ href: "/explore", label: "Student map", icon: Map }, { href: "/search", label: "Search", icon: Search }];

export function PublicHeader({ name, hasLogo, signedIn }: { name: string; hasLogo: boolean; signedIn: boolean }) {
  const pathname = usePathname();
  return (
    <header className="z-30 flex shrink-0 flex-wrap items-center gap-x-3 border-b bg-card px-4 md:h-14 md:flex-nowrap md:px-6">
      <div className="flex h-14 min-w-0 flex-1 items-center gap-3 md:flex-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {hasLogo ? <img src="/api/settings/logo" alt="" className="size-8 rounded-lg object-contain" /> : <Logo />}
        <span className="truncate font-semibold md:max-w-72">{name}</span>
      </div>
      <nav aria-label="Pages" className="order-last grid w-full grid-cols-2 md:order-none md:ml-4 md:flex md:h-full md:w-auto md:flex-1">
        {PAGES.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={cn("flex h-11 items-center justify-center gap-2 border-b-2 px-4 font-medium transition-colors md:h-full", pathname === href ? "border-primary text-primary dark:border-ring dark:text-ring" : "border-transparent text-muted-foreground hover:text-foreground")}>
            <Icon className="size-4" aria-hidden />{label}
          </Link>
        ))}
      </nav>
      <ThemeMenu />
      <Button asChild variant="outline"><Link href={signedIn ? "/dashboard" : "/login"}>{signedIn ? "Dashboard" : "Sign in"}</Link></Button>
    </header>
  );
}

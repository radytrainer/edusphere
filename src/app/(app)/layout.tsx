import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { SessionProvider } from "@/components/session";
import { getCurrentUser } from "@/server/auth";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  const collapsed = (await cookies()).get("sidebar")?.value === "collapsed";
  const { mustChangePassword: _, ...session } = user;
  return <SessionProvider user={session}><AppShell initiallyCollapsed={collapsed}>{children}</AppShell></SessionProvider>;
}

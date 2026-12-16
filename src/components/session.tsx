"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { ThemeProvider } from "next-themes";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import type { PermissionKey } from "@/lib/permissions";
import { ConfirmProvider, TooltipProvider } from "./ui/overlay";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }));
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={client}>
        <MotionConfig reducedMotion="user">
          <TooltipProvider delayDuration={300}><ConfirmProvider>{children}</ConfirmProvider></TooltipProvider>
        </MotionConfig>
        <Toaster position="top-center" richColors closeButton />
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export type SessionUser = { id: string; name: string; email: string; role: string; permissions: PermissionKey[] };
const SessionContext = createContext<SessionUser | null>(null);
export const SessionProvider = ({ user, children }: { user: SessionUser; children: ReactNode }) => <SessionContext.Provider value={user}>{children}</SessionContext.Provider>;
export function useSession() {
  const user = useContext(SessionContext);
  if (!user) throw new Error("useSession outside SessionProvider");
  /** Hides controls only. The server enforces every permission again. */
  const can = (...keys: PermissionKey[]) => keys.some((k) => user.permissions.includes(k));
  return { user, can };
}

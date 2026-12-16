"use client";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { api, ApiError, type Json } from "@/lib/api";

/** GET a REST path. The path is the cache key. Pass null to wait. */
export function useApi<T>(path: string | null) {
  return useQuery<Json<T>, ApiError>({ queryKey: [path], queryFn: () => api<Json<T>>(path!), enabled: path !== null, placeholderData: keepPreviousData });
}

/** Runs a mutation with a toast, refreshes everything on screen, and reports whether it worked. */
export function useAction() {
  const client = useQueryClient();
  const [pending, setPending] = useState(false);
  const run = useCallback(async (action: () => Promise<unknown>, success?: string) => {
    setPending(true);
    try {
      await action();
      if (success) toast.success(success);
      await client.invalidateQueries();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
      return false;
    } finally {
      setPending(false);
    }
  }, [client]);
  return { run, pending };
}

/** Filters live in the URL, so views can be shared, bookmarked and reached by drill-down. */
export function useUrlState() {
  const params = useSearchParams(), router = useRouter(), pathname = usePathname();
  const set = useCallback((changes: Record<string, string | null | undefined>, keepPage = false) => {
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k);
    if (!keepPage) next.delete("page");
    const s = next.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [router, pathname]);
  return { params, get: (k: string) => params.get(k) ?? "", set };
}

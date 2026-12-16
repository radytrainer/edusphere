"use client";
import { useMemo } from "react";
import { query } from "@/lib/api";
import type { AcademicYearRow, ClassRow, GenerationRow, ProgramRow } from "@/server/services/academics";
import { useApi } from "./use-data";

export const useGenerations = () => useApi<GenerationRow[]>("/generations");
export const usePrograms = () => useApi<ProgramRow[]>("/programs");
export const useAcademicYears = () => useApi<AcademicYearRow[]>("/academic-years");
export const useClasses = (generationId?: string | null, programId?: string | null) =>
  useApi<ClassRow[]>(generationId === null ? null : `/classes${query({ generationId, programId })}`);

export function useGenerationOptions() {
  const { data } = useGenerations();
  return useMemo(() => (data ?? []).map((g) => ({ value: g.id, label: g.name })), [data]);
}
export function useProgramOptions(activeOnly = false) {
  const { data } = usePrograms();
  return useMemo(() => (data ?? []).filter((p) => !activeOnly || !p.archivedAt).map((p) => ({ value: p.id, label: p.code, hint: p.archivedAt ? "Archived" : undefined })), [data, activeOnly]);
}
type Location = { code: string; nameEn: string; nameKm: string; type: string };
/** Provinces for "", otherwise the children of `parent`. Pass null to load nothing. */
export function useLocationOptions(parent: string | null) {
  const { data } = useApi<Location[]>(parent === null ? null : `/locations${query({ parent })}`);
  return useMemo(() => (parent === null ? [] : (data ?? []).map((l) => ({ value: l.code, label: l.nameEn, hint: l.nameKm }))), [data, parent]);
}

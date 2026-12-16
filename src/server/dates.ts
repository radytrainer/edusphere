import { todayISO } from "@/lib/utils";

export const toDate = (iso: string | null | undefined) => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);
export const today = () => toDate(todayISO())!;

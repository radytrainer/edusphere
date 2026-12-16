import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** School-local calendar date. Cambodia is UTC+7 all year. */
export function todayISO(now = new Date()) {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

export function ageFrom(dob: string | Date | null | undefined, today = todayISO()): number | null {
  if (!dob) return null;
  const birth = (typeof dob === "string" ? dob : dob.toISOString()).slice(0, 10);
  const age = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  return today.slice(5) < birth.slice(5) ? age - 1 : age;
}

/** Shift a YYYY-MM-DD date by whole years, clamping 29 February. */
export function addYears(iso: string, years: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  return `${String(y + years).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

type Names = { firstNameEn?: string | null; lastNameEn?: string | null; firstNameKm?: string | null; lastNameKm?: string | null };
export const nameEn = (s: Names) => [s.lastNameEn, s.firstNameEn].filter(Boolean).join(" ");
export const nameKm = (s: Names) => [s.lastNameKm, s.firstNameKm].filter(Boolean).join(" ");
export const displayName = (s: Names) => nameEn(s) || nameKm(s);

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Phnom_Penh" });
/** Calendar dates (stored without a time). */
export const fmtDate = (v?: string | Date | null) => (v ? dateFmt.format(new Date(v)) : "–");
/** Moments in time. */
export const fmtDateTime = (v?: string | Date | null) => (v ? timeFmt.format(new Date(v)) : "–");
export const fmtNumber = (n: number) => new Intl.NumberFormat("en-US").format(n);
export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);

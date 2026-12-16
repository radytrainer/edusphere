import { fmtNumber } from "@/lib/utils";

export const HIDDEN = <span className="text-[13px] font-normal text-muted-foreground" title="Hidden to protect privacy">Too few to show</span>;
export const people = (n: number) => `${fmtNumber(n)} ${n === 1 ? "student" : "students"}`;

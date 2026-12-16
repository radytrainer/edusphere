import { Mars, Venus } from "lucide-react";
import { COLORS } from "@/components/charts";
import { cn, fmtNumber } from "@/lib/utils";

/** Male and female figures with their icons, in the same colours as the charts. */
export const GenderCounts = ({ male, female, className }: { male: number; female: number; className?: string }) => (
  <span className={cn("flex flex-wrap gap-x-4 gap-y-1 tabular-nums", className)}>
    {([[Mars, male, "male", COLORS.blue], [Venus, female, "female", COLORS.orange]] as const).map(([Icon, n, label, color]) => (
      <span key={label} className="flex items-center gap-1 whitespace-nowrap"><Icon aria-hidden className="size-4 shrink-0" strokeWidth={2.5} style={{ color }} /><span className="font-semibold">{fmtNumber(n)}</span> <span className="text-muted-foreground">{label}</span></span>
    ))}
  </span>
);

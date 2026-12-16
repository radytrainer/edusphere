"use client";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle, type LucideIcon } from "lucide-react";
import { Slot } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const button = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
        outline: "border border-input bg-card hover:bg-muted",
        ghost: "hover:bg-muted",
        danger: "bg-danger text-white hover:bg-danger-hover dark:text-background",
        link: "text-primary underline-offset-4 hover:underline",
      },
      // Touch targets stay at least 44px on phones.
      size: { md: "h-11 px-4 md:h-9 md:px-3.5", sm: "h-10 px-3 text-[13px] md:h-8 md:px-2.5", icon: "size-11 md:size-9", inline: "h-auto p-0" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);
type ButtonProps = ComponentProps<"button"> & VariantProps<typeof button> & { asChild?: boolean; loading?: boolean };
export function Button({ className, variant, size, asChild, loading, children, disabled, type = "button", ...props }: ButtonProps) {
  const classes = cn(button({ variant, size }), className);
  if (asChild) return <Slot.Root className={classes} {...props}>{children}</Slot.Root>;
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}{children}
    </button>
  );
}

export const Card = ({ className, ...p }: ComponentProps<"section">) => <section className={cn("rounded-xl border bg-card shadow-card", className)} {...p} />;
export function CardHeader({ title, description, actions, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-4 pb-3 md:px-5", className)}>
      <div className="min-w-0 flex-1 basis-48">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {description && <p className="text-[13px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

const field = "w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base transition-colors placeholder:text-muted-foreground/80 disabled:opacity-60 aria-invalid:border-danger md:text-sm";
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cn(field, "h-11 md:h-9", className)} {...p} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea rows={3} className={cn(field, "py-2", className)} {...p} />;
export const Label = ({ className, ...p }: ComponentProps<"label">) => <label className={cn("text-[13px] font-medium", className)} {...p} />;
export const Checkbox = ({ className, ...p }: ComponentProps<"input">) => <input type="checkbox" className={cn("size-5 shrink-0 cursor-pointer rounded accent-primary md:size-4", className)} {...p} />;

export function Field({ label, htmlFor, error, help, required, children, className }: { label: ReactNode; htmlFor?: string; error?: string; help?: ReactNode; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}{required && <span className="text-danger" aria-hidden> *</span>}</Label>
      {children}
      {error ? <p id={htmlFor && `${htmlFor}-error`} role="alert" className="text-[13px] text-danger">{error}</p> : help && <p className="text-[13px] text-muted-foreground">{help}</p>}
    </div>
  );
}

const TONES = {
  neutral: "bg-muted text-muted-foreground", blue: "bg-primary-soft text-primary dark:text-ring", indigo: "bg-info-soft text-info",
  green: "bg-success-soft text-success", orange: "bg-warning-soft text-warning", red: "bg-danger-soft text-danger",
};
export type Tone = keyof typeof TONES;
export const Badge = ({ tone = "neutral", className, ...p }: ComponentProps<"span"> & { tone?: Tone }) => (
  <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONES[tone], className)} {...p} />
);

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-pulse rounded-lg bg-muted", className)} />;

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Icon className="size-8 text-muted-foreground" strokeWidth={1.5} aria-hidden />
      <p className="font-medium">{title}</p>
      {children && <p className="max-w-md text-muted-foreground">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <p className="font-medium">This could not be loaded</p>
      <p className="text-muted-foreground">{message}</p>
      {retry && <Button variant="outline" onClick={retry}>Try again</Button>}
    </div>
  );
}

"use client";
import { X } from "lucide-react";
import { AlertDialog as A, Dialog as D, DropdownMenu as M, Popover as P, Tabs as T, Tooltip as Tip } from "radix-ui";
import { createContext, useCallback, useContext, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./core";

const scrim = "fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0";
const pop = "z-50 rounded-xl border bg-card shadow-lg data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0";

/** A bottom sheet on phones and a centred dialog from `sm` up. */
export function Dialog({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={scrim} />
        <D.Content
          aria-describedby={description ? undefined : ""}
          className={cn("fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl border bg-card shadow-xl duration-200 data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-8 data-[state=open]:fade-in-0 sm:inset-x-4 sm:top-1/2 sm:bottom-auto sm:mx-auto sm:max-w-lg sm:-translate-y-1/2 sm:rounded-2xl", wide && "sm:max-w-3xl")}
        >
          <div className="flex items-start justify-between gap-4 border-b px-5 py-4">
            <div>
              <D.Title className="text-base font-semibold">{title}</D.Title>
              {description && <D.Description className="text-[13px] text-muted-foreground">{description}</D.Description>}
            </div>
            <D.Close asChild><Button variant="ghost" size="icon" className="-mt-1.5 -mr-2" aria-label="Close"><X /></Button></D.Close>
          </div>
          <div className="overflow-y-auto overscroll-contain p-5">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

type Confirm = { title: string; description?: string; confirmLabel: string; danger?: boolean };
const ConfirmContext = createContext<(c: Confirm) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmContext);
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Confirm | null>(null);
  const [open, setOpen] = useState(false);
  const resolve = useRef<(v: boolean) => void>(undefined);
  const ask = useCallback((c: Confirm) => new Promise<boolean>((r) => { resolve.current = r; setState(c); setOpen(true); }), []);
  const close = (v: boolean) => { resolve.current?.(v); resolve.current = undefined; setOpen(false); };
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <A.Root open={open} onOpenChange={(v) => { if (!v) close(false); }}>
        <A.Portal>
          <A.Overlay className={scrim} />
          <A.Content aria-describedby={state?.description ? undefined : ""} className="fixed inset-x-4 top-1/2 z-50 mx-auto max-w-md -translate-y-1/2 rounded-2xl border bg-card p-5 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
            <A.Title className="text-base font-semibold">{state?.title}</A.Title>
            {state?.description && <A.Description className="mt-1.5 text-muted-foreground">{state.description}</A.Description>}
            <div className="mt-5 flex justify-end gap-2">
              <A.Cancel asChild><Button variant="outline">Cancel</Button></A.Cancel>
              <Button variant={state?.danger ? "danger" : "primary"} onClick={() => close(true)}>{state?.confirmLabel}</Button>
            </div>
          </A.Content>
        </A.Portal>
      </A.Root>
    </ConfirmContext.Provider>
  );
}

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;
export const MenuContent = ({ className, ...p }: ComponentProps<typeof M.Content>) => (
  <M.Portal><M.Content align="end" sideOffset={6} collisionPadding={8} className={cn(pop, "min-w-44 p-1", className)} {...p} /></M.Portal>
);
export const MenuItem = ({ className, danger, ...p }: ComponentProps<typeof M.Item> & { danger?: boolean }) => (
  <M.Item className={cn("flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-muted md:min-h-8 [&_svg]:size-4 [&_svg]:text-muted-foreground", danger && "text-danger [&_svg]:text-danger", className)} {...p} />
);
export const MenuLabel = ({ className, ...p }: ComponentProps<typeof M.Label>) => <M.Label className={cn("px-2.5 py-1.5 text-xs text-muted-foreground", className)} {...p} />;
export const MenuSeparator = () => <M.Separator className="my-1 h-px bg-border" />;

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverContent = ({ className, ...p }: ComponentProps<typeof P.Content>) => (
  <P.Portal><P.Content align="start" sideOffset={6} collisionPadding={8} className={cn(pop, "outline-none", className)} {...p} /></P.Portal>
);

export const Tabs = T.Root;
export const TabsList = ({ className, ...p }: ComponentProps<typeof T.List>) => (
  <div className="no-print -mx-4 overflow-x-auto border-b px-4 [scrollbar-width:none] md:mx-0 md:px-0"><T.List className={cn("flex w-max gap-1", className)} {...p} /></div>
);
export const Tab = ({ className, ...p }: ComponentProps<typeof T.Trigger>) => (
  <T.Trigger className={cn("-mb-px h-11 border-b-2 border-transparent px-3 font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground md:h-10", className)} {...p} />
);
export const TabPanel = ({ className, ...p }: ComponentProps<typeof T.Content>) => <T.Content className={cn("pt-5 outline-none data-[state=active]:animate-in data-[state=active]:fade-in-0", className)} {...p} />;

export const TooltipProvider = Tip.Provider;
export function Tooltip({ label, side = "top", children }: { label: ReactNode; side?: "top" | "right" | "bottom"; children: ReactNode }) {
  return (
    <Tip.Root>
      <Tip.Trigger asChild>{children}</Tip.Trigger>
      <Tip.Portal><Tip.Content side={side} sideOffset={6} className="z-50 rounded-md bg-foreground px-2 py-1 text-xs text-background animate-in fade-in-0">{label}</Tip.Content></Tip.Portal>
    </Tip.Root>
  );
}

"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ReactNode } from "react";
import { Controller, useForm, type Control, type FieldErrors, type FieldValues, type Resolver, type UseFormSetError } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { useAction } from "@/hooks/use-data";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Select, type Option } from "./combobox";
import { Button, Checkbox, Field, Input, Textarea } from "./core";
import { Dialog } from "./overlay";

export type FieldDef = {
  name: string; label: string; type?: "text" | "number" | "date" | "email" | "password" | "tel" | "textarea" | "select" | "checkbox";
  options?: Option[]; required?: boolean; help?: ReactNode; placeholder?: string; wide?: boolean; lang?: string; disabled?: boolean; onPick?: (value: string) => void;
};

const errorAt = (errors: FieldErrors, name: string) =>
  name.split(".").reduce<unknown>((e, k) => (e as Record<string, unknown> | undefined)?.[k], errors) as { message?: string } | undefined;

/** Copies server-side field errors next to their inputs. Returns true when at least one was placed. */
export function applyServerErrors(e: unknown, setError: UseFormSetError<FieldValues>) {
  if (!(e instanceof ApiError)) return false;
  for (const [name, message] of Object.entries(e.fields)) setError(name, { message });
  return Object.keys(e.fields).length > 0;
}

export function FormField({ def: d, control, errors }: { def: FieldDef; control: Control<FieldValues>; errors: FieldErrors }) {
  const id = `f-${d.name}`, error = errorAt(errors, d.name)?.message;
  return (
    <Controller name={d.name} control={control} render={({ field }) => {
      if (d.type === "checkbox")
        return (
          <label className={cn("flex items-start gap-2.5 py-1", d.wide && "sm:col-span-2")}>
            <Checkbox checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} ref={field.ref} disabled={d.disabled} className="mt-0.5" />
            <span><span className="font-medium">{d.label}</span>{d.help && <span className="block text-[13px] text-muted-foreground">{d.help}</span>}{error && <span role="alert" className="block text-[13px] text-danger">{error}</span>}</span>
          </label>
        );
      const common = { id, disabled: d.disabled, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined };
      return (
        <Field label={d.label} htmlFor={id} error={error} help={d.help} required={d.required} className={cn(d.wide && "sm:col-span-2")}>
          {d.type === "select" ? (
            <Select id={id} options={d.options ?? []} value={field.value} onChange={(v) => { field.onChange(v); d.onPick?.(v); }} placeholder={d.placeholder} clearable={!d.required} invalid={Boolean(error)} disabled={d.disabled} label={d.label} />
          ) : d.type === "textarea" ? (
            <Textarea {...field} {...common} value={field.value ?? ""} placeholder={d.placeholder} />
          ) : (
            <Input {...field} {...common} value={field.value ?? ""} type={d.type === "number" ? "text" : (d.type ?? "text")} inputMode={d.type === "number" ? "decimal" : undefined} lang={d.lang} placeholder={d.placeholder} autoComplete={d.type === "password" ? "new-password" : "off"} />
          )}
        </Field>
      );
    }} />
  );
}

type FormProps = {
  fields: FieldDef[]; schema: z.ZodType; initial: Record<string, unknown>; submitLabel: string; success: string;
  onSubmit: (values: Record<string, unknown>) => Promise<unknown>; /** Without it there is no Cancel button. */
  onDone?: () => void; children?: ReactNode;
};
export function SimpleForm({ fields, schema, initial, submitLabel, success, onSubmit, onDone, children }: FormProps) {
  const { run, pending } = useAction();
  const { control, handleSubmit, setError, formState: { errors } } = useForm<FieldValues>({ defaultValues: initial, resolver: zodResolver(schema as never) as unknown as Resolver<FieldValues> });
  const submit = handleSubmit(async (values) => {
    // Values stay in the form when the server rejects them.
    const ok = await run(async () => {
      try {
        await onSubmit(values);
      } catch (e) {
        applyServerErrors(e, setError);
        throw e;
      }
    }, success);
    if (ok) onDone?.();
  }, (errs) => { if (!Object.keys(errs).some((k) => fields.some((f) => f.name === k))) toast.error("Please check the form"); });
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      {fields.map((f) => <FormField key={f.name} def={f} control={control} errors={errors} />)}
      {children}
      <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
        {onDone && <Button variant="outline" onClick={onDone}>Cancel</Button>}
        <Button type="submit" loading={pending}>{submitLabel}</Button>
      </div>
    </form>
  );
}
export function FormDialog({ open, onOpenChange, title, description, ...form }: Omit<FormProps, "onDone"> & { open: boolean; onOpenChange: (v: boolean) => void; title: string; description?: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <SimpleForm {...form} onDone={() => onOpenChange(false)} />
    </Dialog>
  );
}

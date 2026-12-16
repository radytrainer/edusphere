"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Logo } from "@/components/logo";
import { Button, Card, Field, Input } from "@/components/ui/core";
import { api } from "@/lib/api";
import { loginSchema } from "@/lib/schemas";

/** Only same-site paths, so a crafted link cannot send people elsewhere after signing in. */
function nextPath() {
  const next = new URLSearchParams(window.location.search).get("next") ?? "";
  return /^\/(?![/\\])/.test(next) ? next : "/dashboard";
}

export function LoginForm({ explore }: { explore: boolean }) {
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.input<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const submit = handleSubmit(async (values) => {
    setError("");
    try {
      const { mustChangePassword } = await api<{ mustChangePassword: boolean }>("/auth/login", { body: values });
      window.location.assign(mustChangePassword ? "/change-password" : nextPath());
      await new Promise(() => undefined); // keep the button busy until the page changes
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed");
    }
  });
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <Logo className="size-11" />
          <div>
            <h1 className="text-xl font-semibold">EduSphere</h1>
            <p className="text-[13px] text-muted-foreground">Manage Students. Understand Data. Empower Futures.</p>
          </div>
        </div>
        <Card className="p-5">
          <form onSubmit={submit} noValidate className="grid gap-4">
            <Field label="Email" htmlFor="email" error={errors.email?.message}><Input id="email" type="email" autoComplete="username" autoFocus {...register("email")} aria-invalid={Boolean(errors.email)} /></Field>
            <Field label="Password" htmlFor="password" error={errors.password?.message}><Input id="password" type="password" autoComplete="current-password" {...register("password")} aria-invalid={Boolean(errors.password)} /></Field>
            {error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">{error}</p>}
            <Button type="submit" loading={isSubmitting}>Sign in</Button>
          </form>
        </Card>
        <p className="mt-4 text-center text-[13px] text-muted-foreground">Forgot your password? Ask an administrator to reset it.</p>
        {explore && <p className="mt-2 text-center"><Link href="/explore" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline dark:text-ring">Student map and search, without signing in</Link></p>}
      </div>
    </main>
  );
}

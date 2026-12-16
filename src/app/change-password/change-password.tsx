"use client";
import { SimpleForm } from "@/components/ui/form-dialog";
import { Card, CardHeader } from "@/components/ui/core";
import { api } from "@/lib/api";
import { changePasswordSchema } from "@/lib/schemas";

export function ChangePassword({ required }: { required: boolean }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-md pb-5">
        <CardHeader title="Change your password" description={required ? "Choose your own password before you continue." : "Other devices will be signed out."} />
        <div className="px-4 md:px-5">
          <SimpleForm schema={changePasswordSchema} initial={{ currentPassword: "", newPassword: "" }} submitLabel="Change password" success="Password changed"
            fields={[{ name: "currentPassword", label: "Current password", type: "password", required: true, wide: true }, { name: "newPassword", label: "New password", type: "password", required: true, wide: true, help: "At least 12 characters" }]}
            onSubmit={(body) => api("/auth/password", { body })} onDone={() => window.location.assign("/dashboard")} />
        </div>
      </Card>
    </main>
  );
}

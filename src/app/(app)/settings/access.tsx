"use client";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { DataTable, type TableColumn } from "@/components/common";
import { useSession } from "@/components/session";
import { Badge, Button, Card, CardHeader, Checkbox, ErrorState, Field, Input, Skeleton } from "@/components/ui/core";
import { FormDialog } from "@/components/ui/form-dialog";
import { Dialog, useConfirm } from "@/components/ui/overlay";
import { useAction, useApi } from "@/hooks/use-data";
import { api, type Json } from "@/lib/api";
import { PERMISSIONS, type PermissionKey } from "@/lib/permissions";
import { roleSchema, userCreateSchema, userUpdateSchema } from "@/lib/schemas";
import { fmtDateTime } from "@/lib/utils";
import type { RoleRow, UserRow } from "@/server/services/admin";

type User = Json<UserRow>;
type Role = Json<RoleRow>;

export function UsersTab() {
  const { data, error } = useApi<UserRow[]>("/users"), roles = (useApi<RoleRow[]>("/roles").data ?? []).map((r) => ({ value: r.id, label: r.name }));
  const [edit, setEdit] = useState<User | true | null>(null);
  const state = (u: User) => <Badge tone={!u.isActive ? "neutral" : u.mustChangePassword ? "orange" : "green"}>{!u.isActive ? "Deactivated" : u.mustChangePassword ? "Must change password" : "Active"}</Badge>;
  const button = (u: User) => <Button variant="ghost" size="icon" aria-label={`Edit ${u.name}`} onClick={() => setEdit(u)}><Pencil /></Button>;
  const columns: TableColumn<User>[] = [
    { key: "name", label: "Name", cell: (u) => <span><span className="font-medium">{u.name}</span><span className="block text-[13px] text-muted-foreground">{u.email}</span></span> },
    { key: "role", label: "Role", cell: (u) => u.role.name }, { key: "state", label: "Status", cell: state }, { key: "login", label: "Last sign-in", cell: (u) => fmtDateTime(u.lastLoginAt) },
    { key: "edit", label: <span className="sr-only">Actions</span>, cell: button, className: "w-12" },
  ];
  return (
    <Card>
      <CardHeader title="Users" actions={<Button onClick={() => setEdit(true)}><Plus />Add user</Button>} />
      {error ? <ErrorState message={error.message} /> : !data ? <div className="p-4"><Skeleton className="h-48" /></div> : (
        <DataTable columns={columns} rows={data} rowKey={(u) => u.id} card={(u) => (
          <div className="flex items-center justify-between gap-2"><span className="min-w-0"><span className="block font-medium">{u.name}</span><span className="block truncate text-[13px] text-muted-foreground">{u.email} · {u.role.name}</span>{state(u)}</span>{button(u)}</div>
        )} />
      )}
      {edit === true && (
        <FormDialog open onOpenChange={() => setEdit(null)} title="Add user" description="They choose their own password at first sign-in." schema={userCreateSchema} submitLabel="Add user" success="User added" initial={{ name: "", email: "", roleId: "", password: "" }}
          fields={[{ name: "name", label: "Name", required: true }, { name: "email", label: "Email", type: "email", required: true }, { name: "roleId", label: "Role", type: "select", options: roles, required: true, wide: true }, { name: "password", label: "Temporary password", type: "password", required: true, wide: true, help: "At least 12 characters" }]}
          onSubmit={(body) => api("/users", { body })} />
      )}
      {edit && edit !== true && (
        <FormDialog open onOpenChange={() => setEdit(null)} title={`Edit ${edit.name}`} schema={userUpdateSchema} submitLabel="Save" success="User updated" initial={{ name: edit.name, roleId: edit.role.id, isActive: edit.isActive, password: "" }}
          fields={[{ name: "name", label: "Name", required: true }, { name: "roleId", label: "Role", type: "select", options: roles, required: true }, { name: "password", label: "Reset password", type: "password", wide: true, help: "Leave empty to keep the current one. A reset signs the person out everywhere." }, { name: "isActive", label: "Can sign in", type: "checkbox", wide: true }]}
          onSubmit={(body) => api(`/users/${edit.id}`, { method: "PUT", body })} />
      )}
    </Card>
  );
}

export function Roles() {
  const { data, error } = useApi<RoleRow[]>("/roles"), [edit, setEdit] = useState<Role | true | null>(null), confirm = useConfirm(), { run } = useAction();
  if (error) return <Card><ErrorState message={error.message} /></Card>;
  if (!data) return <Skeleton className="h-64" />;
  const remove = async (r: Role) => { if (await confirm({ title: `Delete ${r.name}?`, confirmLabel: "Delete", danger: true })) void run(() => api(`/roles/${r.id}`, { method: "DELETE" }), "Role deleted"); };
  return (
    <>
      <div className="mb-4 flex justify-end"><Button onClick={() => setEdit(true)}><Plus />Add role</Button></div>
      <div className="grid gap-4 md:grid-cols-2">
        {data.map((r) => (
          <Card key={r.id}>
            <CardHeader title={r.name} description={r.description} actions={r.name !== "Super Administrator" && (
              <span className="-mr-2 flex"><Button variant="ghost" size="icon" aria-label={`Edit ${r.name}`} onClick={() => setEdit(r)}><Pencil /></Button>{!r.isSystem && <Button variant="ghost" size="icon" aria-label={`Delete ${r.name}`} onClick={() => void remove(r)}><Trash2 /></Button>}</span>
            )} />
            <p className="px-4 pb-4 text-[13px] text-muted-foreground md:px-5">{r._count.users} {r._count.users === 1 ? "user" : "users"} · {r.permissions.length} of {Object.keys(PERMISSIONS).length} permissions</p>
          </Card>
        ))}
      </div>
      {edit && <RoleDialog row={edit === true ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function RoleDialog({ row, onClose }: { row?: Role; onClose: () => void }) {
  const { can } = useSession(), { run, pending } = useAction();
  const [name, setName] = useState(row?.name ?? ""), [description, setDescription] = useState(row?.description ?? ""), [permissions, setPermissions] = useState<string[]>(row?.permissions ?? []), [error, setError] = useState("");
  const save = async () => {
    const parsed = roleSchema.safeParse({ name, description, permissions });
    setError(parsed.success ? "" : parsed.error.issues[0].message);
    if (parsed.success && (await run(() => api(`/roles${row ? `/${row.id}` : ""}`, { method: row ? "PUT" : "POST", body: parsed.data }), "Role saved"))) onClose();
  };
  return (
    <Dialog open wide onOpenChange={onClose} title={row ? `Edit ${row.name}` : "Add role"} description="Changes apply immediately to everyone with this role.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="role-name" required error={error}><Input id="role-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Description" htmlFor="role-description"><Input id="role-description" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      </div>
      <fieldset className="mt-5">
        <legend className="mb-2 font-medium">Permissions</legend>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {(Object.entries(PERMISSIONS) as [PermissionKey, string][]).map(([key, label]) => (
            <label key={key} className="flex min-h-10 items-center gap-2.5"><Checkbox checked={permissions.includes(key)} disabled={!can(key)} onChange={(e) => setPermissions(e.target.checked ? [...permissions, key] : permissions.filter((x) => x !== key))} />{label}</label>
          ))}
        </div>
      </fieldset>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={pending} onClick={() => void save()}>Save</Button></div>
    </Dialog>
  );
}

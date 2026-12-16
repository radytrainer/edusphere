"use client";
import { GraduationCap, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DataTable, PageHeader, type TableColumn } from "@/components/common";
import { GenerationDialog } from "@/components/generation-dialog";
import { useSession } from "@/components/session";
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from "@/components/ui/core";
import { useGenerations } from "@/hooks/use-reference";
import type { Json } from "@/lib/api";
import { GENERATION_STATUS } from "@/lib/labels";
import { percent } from "@/lib/utils";
import type { GenerationRow } from "@/server/services/academics";

export const GENERATION_TONE = { PLANNED: "neutral", ACTIVE: "blue", COMPLETED: "green" } as const;
type Row = Json<GenerationRow>;
const status = (g: Row) => <Badge tone={GENERATION_TONE[g.status]}>{GENERATION_STATUS[g.status]}</Badge>;
const years = (g: Row) => `${g.intakeYear} – ${g.graduationYear}`;

export function Generations() {
  const { can } = useSession(), { data, error, refetch } = useGenerations(), [open, setOpen] = useState(false);
  const add = can("generations.manage") && <Button onClick={() => setOpen(true)}><Plus />Create generation</Button>;
  const columns: TableColumn<Row>[] = [
    { key: "name", label: "Generation", cell: (g) => <Link href={`/generations/${g.id}`} className="font-medium hover:text-primary hover:underline dark:hover:text-ring">{g.name}</Link> },
    { key: "years", label: "Study years", cell: years }, { key: "total", label: "Students", numeric: true, cell: (g) => g.total }, { key: "male", label: "Male", numeric: true, cell: (g) => g.male }, { key: "female", label: "Female", numeric: true, cell: (g) => g.female },
    { key: "active", label: "Studying", numeric: true, cell: (g) => g.active }, { key: "graduated", label: "Graduated", numeric: true, cell: (g) => `${g.graduated} (${percent(g.graduated, g.total)}%)` }, { key: "status", label: "Status", cell: status },
  ];
  return (
    <>
      <PageHeader title="Generations" description="Each generation is one intake, named after the year it graduates." actions={add} />
      <Card>{error ? <ErrorState message={error.message} retry={() => void refetch()} /> : !data ? <div className="p-4"><Skeleton className="h-96" /></div> : !data.length ? <EmptyState icon={GraduationCap} title="No generations yet" action={add}>Create the first intake, then register or import its students. The school's records can start in 2005.</EmptyState> : (
        <DataTable columns={columns} rows={data} rowKey={(g) => g.id} card={(g) => <Link href={`/generations/${g.id}`} className="block"><span className="flex items-center justify-between"><span className="font-medium">{g.name}</span>{status(g)}</span><span className="mt-1 block text-[13px] text-muted-foreground">{years(g)} · {g.total} students · {g.male} male, {g.female} female · {g.graduated} graduated</span></Link>} />
      )}</Card>
      {open && <GenerationDialog onClose={() => setOpen(false)} />}
    </>
  );
}

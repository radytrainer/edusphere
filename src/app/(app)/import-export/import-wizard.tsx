"use client";
import { CircleAlert, CircleCheck, Download, FileSpreadsheet, TriangleAlert, Upload } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useSession } from "@/components/session";
import { Select } from "@/components/ui/combobox";
import { Button, Card, CardHeader, Checkbox, Field } from "@/components/ui/core";
import { useAction } from "@/hooks/use-data";
import { useGenerationOptions } from "@/hooks/use-reference";
import { api, downloadFile, type Json } from "@/lib/api";
import { IMPORT_FIELDS } from "@/lib/import-fields";
import { cn } from "@/lib/utils";
import type { processImport, uploadImport, validateImport } from "@/server/services/importer";

type Uploaded = Json<Awaited<ReturnType<typeof uploadImport>>>;
type Checked = Json<Awaited<ReturnType<typeof validateImport>>>;
type Done = Json<Awaited<ReturnType<typeof processImport>>>;
const STEPS = ["Upload", "Match columns", "Check", "Finish"];

const Figures = ({ items }: { items: [string, number, string?][] }) => (
  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
    {items.map(([label, value, tone]) => <div key={label} className="rounded-lg border px-4 py-3"><dt className="text-[13px] text-muted-foreground">{label}</dt><dd className={cn("text-xl font-semibold tabular-nums", value > 0 && tone)}>{value}</dd></div>)}
  </dl>
);

export function ImportWizard() {
  const { can } = useSession(), { run, pending } = useAction(), generations = useGenerationOptions(), input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<Uploaded | null>(null), [checked, setChecked] = useState<Checked | null>(null), [done, setDone] = useState<Done | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({}), [generationId, setGeneration] = useState(""), [historical, setHistorical] = useState(false), [over, setOver] = useState(false);
  const step = done ? 3 : checked ? 2 : file ? 1 : 0, mapped = Object.values(mapping), fromFile = generationId === "file";
  const fields = IMPORT_FIELDS.filter((f) => !f.sensitive || can("students.view_family"));

  const reset = () => {
    if (file && !done) void api(`/imports/${file.id}`, { method: "DELETE" }).catch(() => undefined);
    setFile(null); setChecked(null); setDone(null); setMapping({}); setGeneration(""); setHistorical(false);
  };
  const upload = (f: File | undefined) => {
    if (!f) return;
    const body = new FormData();
    body.set("file", f);
    void run(async () => {
      const r = await api<Uploaded>("/imports", { body }), allowed = new Set(fields.map((x) => x.key));
      setMapping(Object.fromEntries(Object.entries(r.mapping).filter(([, v]) => allowed.has(v))));
      if (Object.values(r.mapping).includes("generation")) setGeneration("file");
      setFile(r);
    });
  };
  const check = () => run(async () => setChecked(await api<Checked>(`/imports/${file!.id}/validate`, { body: { generationId: fromFile ? null : generationId, isHistorical: historical, mapping } })));
  const process = () => run(async () => setDone(await api<Done>(`/imports/${file!.id}/process`, { method: "POST" })), "Import finished");
  const report = () => void run(() => downloadFile(`/imports/${file!.id}/errors`));
  const mapColumn = (index: number, field: string) => setMapping((m) => { const next = { ...m }; if (field) next[index] = field; else delete next[index]; return next; });

  const hint = !mapped.some((m) => /Name(En|Km)$/.test(m)) ? "Match at least one name column"
    : !generationId ? "Choose the target generation"
      : fromFile && !mapped.includes("generation") ? "Match the generation column, or choose one generation" : "";
  return (
    <div className="grid gap-4">
      <ol className="flex gap-2" aria-label="Import steps">
        {STEPS.map((s, i) => <li key={s} aria-current={i === step ? "step" : undefined} className={cn("flex-1 border-t-2 pt-2 text-[13px] font-medium", i <= step ? "border-primary" : "text-muted-foreground")}>{i + 1}. {s}</li>)}
      </ol>

      {step === 0 && (
        <Card className="p-4 md:p-6">
          <input ref={input} type="file" aria-label="Student file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
          <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files[0]); }}
            className={cn("flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors", over && "border-primary bg-primary-soft")}>
            <FileSpreadsheet className="size-9 text-muted-foreground" strokeWidth={1.5} aria-hidden />
            <p className="font-medium">Drop an Excel or CSV file here</p>
            <p className="text-muted-foreground">.xlsx, .xls or .csv, up to 10 MB and 5,000 students. The first sheet is used.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button loading={pending} onClick={() => input.current?.click()}>{!pending && <Upload />}Choose file</Button>
              <Button variant="outline" onClick={() => void run(() => downloadFile("/imports/template"))}><Download />Download template</Button>
            </div>
          </div>
        </Card>
      )}

      {step === 1 && file && (
        <>
          <Card>
            <CardHeader title={file.fileName} description={`${file.total} records found${file.blank ? `, ${file.blank} blank rows skipped` : ""}`} />
            <div className="grid gap-5 border-t p-4 sm:grid-cols-2 md:p-5">
              <Field label="Target generation" required help={fromFile ? "The generation column holds the graduation year: 2007 for students of 2005–2007. Missing generations are created." : undefined}>
                <Select label="Target generation" options={[{ value: "file", label: "Use the generation column in the file" }, ...generations]} value={generationId} onChange={setGeneration} />
              </Field>
              <label className="flex items-start gap-2.5 sm:pt-6">
                <Checkbox checked={historical} onChange={(e) => setHistorical(e.target.checked)} className="mt-0.5" />
                <span><span className="font-medium">These are historical records</span><span className="block text-[13px] text-muted-foreground">Missing or unreadable details are left empty instead of rejecting the student.</span></span>
              </label>
            </div>
          </Card>
          <Card>
            <CardHeader title="Match columns" description="Known headers are matched already. Check them and choose the rest, or leave a column out." />
            <ul className="divide-y border-t">
              {file.headers.map((h, i) => (
                <li key={i} className="grid items-center gap-2 px-4 py-2.5 sm:grid-cols-2 md:px-5">
                  <span className="min-w-0"><span className="font-medium">{h}</span><span className="block truncate text-[13px] text-muted-foreground">{file.preview.map((r) => r.v[i]).filter(Boolean).slice(0, 3).join(", ") || "Empty in the first rows"}</span></span>
                  <Select label={`Field for ${h}`} clearable placeholder="Do not import" value={mapping[i]} onChange={(v) => mapColumn(i, v)} options={fields.filter((f) => f.key === mapping[i] || !mapped.includes(f.key)).map((f) => ({ value: f.key, label: f.label, hint: f.group }))} />
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Preview" description="First rows of the file" />
            <div className="relative overflow-x-auto border-t">
              <table className="w-full text-left text-[13px]">
                <thead><tr className="border-b bg-background/60 text-muted-foreground"><th scope="col" className="px-4 py-2 font-medium">Row</th>{file.headers.map((h, i) => <th key={i} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
                <tbody>{file.preview.map((r) => <tr key={r.n} className="border-b last:border-0"><td className="px-4 py-2 text-muted-foreground">{r.n}</td>{r.v.map((v, i) => <td key={i} className="max-w-56 truncate px-3 py-2">{v}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </Card>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {hint && <span className="text-muted-foreground">{hint}</span>}
            <Button variant="outline" onClick={reset}>Start over</Button>
            <Button disabled={Boolean(hint)} loading={pending} onClick={() => void check()}>Check records</Button>
          </div>
        </>
      )}

      {step === 2 && checked && (
        <>
          <Card className="p-4 md:p-5">
            <h2 className="mb-3 text-[15px] font-semibold">Nothing has been saved yet. Review the check, then import.</h2>
            <Figures items={[["Ready to import", checked.ready, "text-success"], ["Of these, with warnings", checked.withWarnings, "text-warning"], ["With errors", checked.failed, "text-danger"], ["Duplicates", checked.duplicates, "text-warning"], ["Blank rows skipped", checked.blank]]} />
          </Card>
          {checked.issues.length > 0 && (
            <Card>
              <CardHeader title="Messages" description={checked.issueCount > checked.issues.length ? `First ${checked.issues.length} of ${checked.issueCount}. The report has all of them.` : undefined} actions={<Button size="sm" variant="outline" onClick={report}><Download />Error report</Button>} />
              <ul className="max-h-[28rem] divide-y overflow-y-auto border-t">
                {checked.issues.map((m, i) => (
                  <li key={i} className="flex items-start gap-3 px-4 py-2 md:px-5">
                    {m.severity === "error" ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-label="Error" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-label={m.severity === "duplicate" ? "Duplicate" : "Warning"} />}
                    <span className="w-16 shrink-0 text-muted-foreground tabular-nums">Row {m.row}</span>
                    <span className="min-w-0 break-words">{m.field && <span className="font-medium">{m.field}: </span>}{m.message}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setChecked(null)}>Back to columns</Button>
            <Button disabled={!checked.ready} loading={pending} onClick={() => void process()}>Import {checked.ready} {checked.ready === 1 ? "student" : "students"}</Button>
          </div>
        </>
      )}

      {step === 3 && done && (
        <Card className="p-4 md:p-6">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><CircleCheck className="size-5 text-success" aria-hidden />Import finished</h2>
          <Figures items={[["Total records", done.total], ["Imported", done.imported, "text-success"], ["Failed", done.failed, "text-danger"], ["Duplicates", done.duplicates, "text-warning"], ["Skipped", done.skipped]]} />
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild><Link href={fromFile ? "/students?sort=created:desc" : `/students?generationId=${generationId}&sort=created:desc`}>View students</Link></Button>
            {done.failed + done.duplicates > 0 && <Button variant="outline" onClick={report}><Download />Error report</Button>}
            <Button variant="outline" onClick={reset}>Import another file</Button>
          </div>
        </Card>
      )}
    </div>
  );
}

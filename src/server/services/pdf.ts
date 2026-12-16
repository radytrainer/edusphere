import path from "node:path";
import PDFDocument from "pdfkit";
import { fmtDate, fmtDateTime, fmtNumber } from "@/lib/utils";
import { getSchool } from "./admin";
import { readStored } from "./files";
import type { Transcript } from "./results";
import { GENDER } from "@/lib/labels";
import { nameEn, nameKm } from "@/lib/utils";

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
/** Battambang covers both Khmer and Latin, and pdfkit shapes Khmer clusters correctly with it. */
const REGULAR = path.join(FONT_DIR, "Battambang-Regular.ttf"), BOLD = path.join(FONT_DIR, "Battambang-Bold.ttf");
const INK = "#0f172a", MUTED = "#64748b", LINE = "#e2e8f0", BLUE = "#1d4ed8", STRIPE = "#f8fafc";
/** Chart series colours, in fixed order (validated for colour-blind readers). */
const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600"];
const seriesColor = (key: string, i: number) => (key.startsWith("other") ? "#94a3b8" : SERIES[i]);
const M = 40, MAX_BARS = 30;

/** Battambang has no accented Latin letters or typographic dashes, which would print as empty boxes. */
const PLAIN: Record<string, string> = { "·": "-", "–": "-", "—": "-", "→": "->", "…": "...", "“": '"', "”": '"', "‘": "'", "’": "'" };
export const printable = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").replace(/[·–—→…“”‘’]/g, (c) => PLAIN[c]);

type Type = "text" | "number" | "percent" | "money" | "date";
type Col = { key: string; label: string; type: Type; weight?: number };
export type PdfReport = {
  title: string; subtitle?: string; summary?: { label: string; value: string }[]; columns: Col[]; rows: Record<string, unknown>[];
  chart?: { type: "bar" | "stacked"; x: string; unit: "number" | "percent"; series: { key: string; label: string }[] } | null;
};

export function formatCell(v: unknown, type: Type): string {
  if (v == null || v === "") return "";
  if (type === "date") return fmtDate(v as string);
  if (type === "number") return fmtNumber(Number(v));
  if (type === "percent") return `${Number(v)}%`;
  if (type === "money") return `$${fmtNumber(Number(v))}`;
  return String(v);
}

async function start(title: string, subtitle: string | undefined, landscape: boolean) {
  const school = await getSchool();
  const doc = new PDFDocument({ size: "A4", layout: landscape ? "landscape" : "portrait", margin: M, bufferPages: true, font: REGULAR, info: { Title: title, Author: school.name, Creator: "EduSphere" } });
  const write = doc.text.bind(doc) as (s: string, ...rest: unknown[]) => typeof doc, measure = doc.heightOfString.bind(doc);
  doc.text = ((s: string, ...rest: unknown[]) => write(printable(s), ...rest)) as typeof doc.text;
  doc.heightOfString = ((s, options) => measure(printable(s), options)) as typeof doc.heightOfString;
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => { doc.on("data", (c: Buffer) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
  doc.registerFont("r", REGULAR).registerFont("b", BOLD);
  let x = M;
  const logo = school.logoKey ? await readStored(school.logoKey).catch(() => null) : null;
  if (logo) { doc.image(logo, M, M, { fit: [48, 48] }); x += 60; }
  const right = doc.page.width - M;
  doc.font("b").fontSize(13).fillColor(BLUE).text(school.name, x, M, { lineBreak: false });
  if (school.nameKm) doc.font("r").fontSize(10).fillColor(MUTED).text(school.nameKm, x, M + 20, { lineBreak: false });
  doc.font("r").fontSize(8).fillColor(MUTED).text(`Generated ${fmtDateTime(new Date())}`, right - 200, M + 3, { width: 200, align: "right" });
  doc.moveTo(M, M + 54).lineTo(right, M + 54).lineWidth(1).strokeColor(LINE).stroke();
  doc.font("b").fontSize(17).fillColor(INK).text(title, M, M + 62, { width: right - M });
  if (subtitle) doc.font("r").fontSize(9).fillColor(MUTED).text(subtitle, { width: right - M });
  doc.moveDown(0.6);
  return { doc, done, right, width: right - M, bottom: doc.page.height - M - 18, school };
}
type Ctx = Awaited<ReturnType<typeof start>>;

function finish({ doc, done, width, school }: Ctx) {
  const { start: first, count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(first + i);
    doc.page.margins.bottom = 0; // writing in the margin would otherwise add a page
    const y = doc.page.height - M + 4;
    doc.font("r").fontSize(8).fillColor(MUTED).text(`${school.name} · EduSphere`, M, y, { width: width / 2, lineBreak: false });
    doc.text(`Page ${i + 1} of ${count}`, M + width / 2, y, { width: width / 2, align: "right", lineBreak: false });
  }
  doc.end();
  return done;
}

function tiles({ doc, width }: Ctx, items: { label: string; value: string }[]) {
  const w = (width - (items.length - 1) * 10) / items.length, y = doc.y;
  items.forEach((s, i) => {
    const x = M + i * (w + 10);
    doc.roundedRect(x, y, w, 46, 6).lineWidth(1).strokeColor(LINE).stroke();
    doc.font("r").fontSize(8).fillColor(MUTED).text(s.label, x + 10, y + 6, { width: w - 20, height: 12, ellipsis: "..." });
    doc.font("b").fontSize(14).fillColor(INK).text(s.value, x + 10, y + 20, { width: w - 20, lineBreak: false });
  });
  doc.x = M; doc.y = y + 58;
}

function chart({ doc, width }: Ctx, c: NonNullable<PdfReport["chart"]>, rows: PdfReport["rows"]) {
  const data = rows.slice(0, MAX_BARS), height = 150, left = M + 34, plot = width - 34, top = doc.y + 18;
  const val = (r: Record<string, unknown>, k: string) => Number(r[k] ?? 0);
  const raw = Math.max(1, ...data.map((r) => (c.type === "stacked" ? c.series.reduce((s, x) => s + val(r, x.key), 0) : Math.max(...c.series.map((x) => val(r, x.key))))));
  const step = [1, 2, 5, 10].map((m) => m * 10 ** Math.floor(Math.log10(raw / 4 || 1))).find((s) => s * 4 >= raw && (s >= 1)) ?? Math.ceil(raw / 4);
  const max = c.unit === "percent" ? 100 : step * 4, y = (v: number) => top + height - (v / max) * height;
  if (c.series.length > 1) {
    let x = left;
    c.series.forEach((s, i) => {
      doc.roundedRect(x, top - 15, 8, 8, 2).fill(seriesColor(s.key, i));
      doc.font("r").fontSize(8).fillColor(MUTED).text(s.label, x + 12, top - 17, { lineBreak: false });
      x += 26 + doc.widthOfString(s.label);
    });
  }
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i;
    doc.moveTo(left, y(v)).lineTo(left + plot, y(v)).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.font("r").fontSize(7).fillColor(MUTED).text(`${fmtNumber(v)}${c.unit === "percent" ? "%" : ""}`, M, y(v) - 5, { width: 28, align: "right", lineBreak: false });
  }
  const slot = plot / data.length, group = Math.min(slot * 0.7, 44);
  data.forEach((r, i) => {
    const x = left + i * slot + (slot - group) / 2;
    if (c.type === "stacked") {
      let base = 0;
      c.series.forEach((s, si) => {
        const v = val(r, s.key);
        const h = (v / max) * height;
        if (h > 0) doc.rect(x, y(base + v), group, Math.max(h - 1, 0.5)).fill(seriesColor(s.key, si));
        base += v;
      });
    } else c.series.forEach((s, si) => {
      const w = group / c.series.length, h = (val(r, s.key) / max) * height;
      if (h > 0) doc.rect(x + si * w, y(val(r, s.key)), w - 1, h).fill(seriesColor(s.key, si));
    });
    doc.font("r").fontSize(7).fillColor(MUTED).text(String(r[c.x] ?? "").replace(/^Generation /, ""), left + i * slot + 1, top + height + 4, { width: slot - 2, height: 20, align: "center", ellipsis: "..." });
  });
  doc.x = M; doc.y = top + height + 30;
  if (rows.length > data.length) doc.fontSize(7).fillColor(MUTED).text(`The chart shows the first ${data.length} of ${rows.length} rows. All rows are in the table.`, M).moveDown(0.5);
}

function table({ doc, width, bottom }: Ctx, columns: Col[], rows: Record<string, unknown>[]) {
  const size = columns.length > 9 ? 7 : 8, pad = 4;
  const weights = columns.map((c) => c.weight ?? (c.type === "text" ? 1.6 : 1)), sum = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (w / sum) * width);
  const line = (cells: string[], font: "r" | "b", fill: string | null, ink: string) => {
    doc.font(font).fontSize(size);
    const h = Math.max(...cells.map((c, i) => doc.heightOfString(c || " ", { width: widths[i] - pad * 2 }))) + pad * 1.5;
    if (doc.y + h > bottom) { doc.addPage(); doc.y = M; if (font === "r") line(columns.map((c) => c.label), "b", BLUE, "#ffffff"); doc.font(font).fontSize(size); }
    const y = doc.y;
    if (fill) doc.rect(M, y, width, h).fill(fill);
    let x = M;
    cells.forEach((c, i) => {
      doc.fillColor(ink).text(c, x + pad, y + pad * 0.75, { width: widths[i] - pad * 2, align: columns[i].type === "text" || columns[i].type === "date" ? "left" : "right" });
      x += widths[i];
    });
    doc.x = M; doc.y = y + h;
  };
  line(columns.map((c) => c.label), "b", BLUE, "#ffffff");
  rows.forEach((r, i) => line(columns.map((c) => formatCell(r[c.key], c.type)), "r", i % 2 ? STRIPE : null, INK));
  if (!rows.length) doc.moveDown().font("r").fontSize(9).fillColor(MUTED).text("No records match these filters.", M);
}

export async function reportPdf(r: PdfReport): Promise<Buffer> {
  const ctx = await start(r.title, r.subtitle, r.columns.length > 6);
  if (r.summary?.length) tiles(ctx, r.summary);
  if (r.chart && r.rows.length) chart(ctx, r.chart, r.rows);
  table(ctx, r.columns, r.rows);
  return finish(ctx);
}

export async function transcriptPdf(t: Transcript): Promise<Buffer> {
  const s = t.student;
  const ctx = await start("Academic transcript", undefined, false);
  const { doc, width } = ctx;
  const facts: [string, string][] = [
    ["Name", [nameEn(s), nameKm(s)].filter(Boolean).join(" · ")], ["Student code", s.studentCode],
    ["Date of birth", fmtDate(s.dateOfBirth)], ["Gender", s.gender ? GENDER[s.gender] : "–"],
    ["Generation", s.generation.name], ["Program", s.program ? `${s.program.code} – ${s.program.name}` : "–"],
  ];
  const y = doc.y;
  facts.forEach(([label, value], i) => {
    const x = M + (i % 2) * (width / 2), top = y + Math.floor(i / 2) * 20;
    doc.font("r").fontSize(8).fillColor(MUTED).text(label, x, top + 1, { width: 70 });
    doc.font("b").fontSize(9).fillColor(INK).text(value, x + 72, top, { width: width / 2 - 80, height: 16, ellipsis: "..." });
  });
  doc.x = M; doc.y = y + 70;
  tiles(ctx, [{ label: "GPA", value: t.gpa?.toFixed(2) ?? "–" }, { label: "Average", value: t.average === null ? "–" : `${t.average}%` }, { label: "Credits earned", value: String(t.creditsEarned) }]);
  const columns: Col[] = [
    { key: "term", label: "Term", type: "text", weight: 1.1 }, { key: "code", label: "Code", type: "text", weight: 1 }, { key: "name", label: "Course", type: "text", weight: 3 },
    { key: "credits", label: "Credits", type: "number", weight: 0.8 }, { key: "percent", label: "Score", type: "percent", weight: 0.9 }, { key: "grade", label: "Grade", type: "text", weight: 1 },
  ];
  for (const [year, courses] of Map.groupBy(t.courses, (c) => `Year ${c.yearLevel} (${c.academicYear})`)) {
    if (doc.y > ctx.bottom - 60) { doc.addPage(); doc.y = M; }
    doc.moveDown(0.6).font("b").fontSize(11).fillColor(INK).text(year, M).moveDown(0.2);
    table(ctx, columns, courses.map((c) => ({ ...c, grade: c.grade?.letter ?? "In progress" })));
  }
  if (!t.courses.length) doc.font("r").fontSize(9).fillColor(MUTED).text("No results have been recorded yet.", M);
  return finish(ctx);
}

import ExcelJS from "exceljs";
import { todayISO } from "@/lib/utils";
import { getSchool } from "./admin";
import { readStored } from "./files";

export type SheetColumn = { key: string; label: string; type: "text" | "number" | "percent" | "money" | "date"; width?: number; options?: string[] };
export type Sheet = { name: string; title?: string; subtitle?: string; columns: SheetColumn[]; rows: Record<string, unknown>[]; totals?: boolean; blankRows?: number };

const BLUE = "FF1D4ED8", FONT = "Khmer OS Battambang";
const FORMAT: Partial<Record<SheetColumn["type"], string>> = { number: "#,##0.##", percent: '0.0"%"', money: '"$"#,##0.00', date: "dd/mm/yyyy" };

/** Excel forbids some characters in sheet names and limits them to 31. */
const sheetName = (s: string) => s.replace(/[\\/?*[\]:]/g, " ").slice(0, 31);

/** Every sheet gets school branding, filters, frozen headers and real data types. */
export async function workbookBuffer(sheets: Sheet[]): Promise<Buffer> {
  const school = await getSchool();
  const book = new ExcelJS.Workbook();
  book.creator = "EduSphere";
  book.created = new Date();
  let logo: number | null = null;
  if (school.logoKey) {
    const extension = school.logoKey.endsWith(".png") ? "png" : "jpeg";
    const data = await readStored(school.logoKey).catch(() => null);
    if (data) logo = book.addImage({ base64: data.toString("base64"), extension });
  }
  for (const s of sheets) {
    const ws = book.addWorksheet(sheetName(s.name), { views: [{ state: "frozen", ySplit: 4 }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "4:4" } });
    const offset = logo === null ? 1 : 2;
    ws.getRow(1).height = 26;
    ws.getCell(1, offset).value = school.name;
    ws.getCell(1, offset).font = { name: FONT, bold: true, size: 16, color: { argb: BLUE } };
    ws.getCell(2, offset).value = s.title ?? s.name;
    ws.getCell(2, offset).font = { name: FONT, bold: true, size: 12 };
    ws.getCell(3, offset).value = s.subtitle ?? `Generated ${todayISO().split("-").reverse().join("/")} · ${s.rows.length} records`;
    ws.getCell(3, offset).font = { name: FONT, size: 10, color: { argb: "FF64748B" } };
    if (logo !== null) ws.addImage(logo, { tl: { col: 0.1, row: 0.1 }, ext: { width: 52, height: 52 } });

    const header = ws.getRow(4);
    header.height = 24;
    s.columns.forEach((c, i) => {
      const cell = header.getCell(i + 1);
      cell.value = c.label;
      cell.font = { name: FONT, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BLUE } };
      cell.alignment = { vertical: "middle", horizontal: c.type === "text" || c.type === "date" ? "left" : "right" };
      const longest = s.rows.slice(0, 200).reduce((m, r) => Math.max(m, String(r[c.key] ?? "").length), c.label.length);
      ws.getColumn(i + 1).width = c.width ?? Math.min(Math.max(longest + 3, 11), 42);
    });
    s.rows.forEach((r, ri) => {
      const row = ws.getRow(5 + ri);
      s.columns.forEach((c, i) => {
        const raw = r[c.key], cell = row.getCell(i + 1);
        // Plain strings are stored as text, never evaluated, so "=…" values from user input are inert.
        cell.value = raw == null || raw === "" ? null : c.type === "date" ? new Date(raw as string | Date) : (raw as string | number);
        cell.font = { name: FONT, size: 11 };
        if (FORMAT[c.type]) cell.numFmt = FORMAT[c.type]!;
        if (ri % 2) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      });
    });
    const last = 4 + s.rows.length;
    if (s.totals && s.rows.length) {
      const row = ws.getRow(last + 1);
      s.columns.forEach((c, i) => {
        const cell = row.getCell(i + 1);
        if (i === 0) cell.value = "Total";
        else if (c.type === "number") {
          const letter = ws.getColumn(i + 1).letter;
          cell.value = { formula: `SUM(${letter}5:${letter}${last})`, result: s.rows.reduce((t, r) => t + Number(r[c.key] ?? 0), 0) };
          cell.numFmt = FORMAT.number!;
        }
        cell.font = { name: FONT, bold: true };
        cell.border = { top: { style: "thin", color: { argb: BLUE } } };
      });
    }
    // Empty template rows still get types and dropdowns.
    for (let r = 5; s.blankRows && r < 5 + s.blankRows; r++)
      s.columns.forEach((c, i) => {
        const cell = ws.getCell(r, i + 1);
        if (c.type === "text") cell.numFmt = "@";
        else if (FORMAT[c.type]) cell.numFmt = FORMAT[c.type]!;
        if (c.options?.length) cell.dataValidation = { type: "list", allowBlank: true, formulae: [c.options[0].startsWith("=") ? c.options[0].slice(1) : `"${c.options.join(",")}"`] };
      });
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(last, 4), column: s.columns.length } };
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}

/** UTF-8 with BOM, so Excel shows Khmer. Leading formula characters are neutralised (CSV injection). */
export function csvBuffer(columns: SheetColumn[], rows: Record<string, unknown>[]): Buffer {
  const cell = (v: unknown) => {
    if (v == null) return "";
    if (typeof v === "number") return String(v);
    let s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
    // A phone number such as +855 12 345 678 is data, not a formula.
    if (/^[=+\-@\t\r]/.test(s) && !/^\+?[\d\s()-]+$/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return Buffer.from("﻿" + [columns.map((c) => cell(c.label)), ...rows.map((r) => columns.map((c) => cell(r[c.key])))].map((r) => r.join(",")).join("\r\n"), "utf8");
}

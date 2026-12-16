import Papa from "papaparse";
import * as XLSX from "xlsx";
import { EDUCATION, GENDER, MARITAL, RESIDENCE, STATUS } from "@/lib/labels";
import { badRequest } from "../errors";

export const MAX_FILE = 10 * 1024 * 1024;
export const MAX_ROWS = 5000;
const MAX_COLUMNS = 100;

const cellText = (v: unknown) => (v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim().slice(0, 2000));

function decode(buffer: Buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe) return new TextDecoder("utf-16le").decode(buffer);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw badRequest("The CSV file is not saved as UTF-8, so Khmer text would be damaged. In Excel choose “CSV UTF-8 (Comma delimited)”.");
  }
}

/** First sheet (or CSV) as text. Row numbers match what the user sees in Excel. */
export function parseTable(fileName: string, buffer: Buffer): { headers: string[]; rows: { n: number; v: string[] }[]; blank: number } {
  const ext = fileName.toLowerCase().split(".").at(-1);
  let matrix: unknown[][];
  if (ext === "csv") {
    matrix = Papa.parse<string[]>(decode(buffer), { skipEmptyLines: false }).data;
  } else if (ext === "xlsx" || ext === "xls") {
    const isZip = buffer[0] === 0x50 && buffer[1] === 0x4b, isOle = buffer[0] === 0xd0 && buffer[1] === 0xcf;
    if (!isZip && !isOle) throw badRequest("This is not a valid Excel file");
    try {
      const book = XLSX.read(buffer, { cellDates: true, UTC: true, sheetRows: MAX_ROWS + 50, cellFormula: false, cellHTML: false });
      matrix = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, raw: true, defval: null, blankrows: true, UTC: true });
    } catch {
      throw badRequest("The Excel file could not be read. It may be damaged or password-protected.");
    }
  } else throw badRequest("Upload an .xlsx, .xls or .csv file");

  const text = matrix.map((r) => r.slice(0, MAX_COLUMNS).map(cellText));
  // Branded templates have a title above the table: the header is the first row with several filled cells.
  const headerIndex = text.findIndex((r) => r.filter(Boolean).length >= 2);
  if (headerIndex < 0) throw badRequest("No table was found. The first sheet needs a header row with at least two columns.");
  const headers = text[headerIndex].map((h, i) => h || `Column ${i + 1}`);
  const body = text.slice(headerIndex + 1).map((v, i) => ({ n: headerIndex + i + 2, v: headers.map((_, c) => v[c] ?? "") }));
  while (body.length && body.at(-1)!.v.every((c) => !c)) body.pop();
  const rows = body.filter((r) => r.v.some(Boolean));
  if (!rows.length) throw badRequest("The file has a header but no records");
  if (rows.length > MAX_ROWS) throw badRequest(`The file has more than ${MAX_ROWS} records. Split it into smaller files.`);
  return { headers, rows, blank: body.length - rows.length };
}

/** Accepts ISO, day-first dates (the Cambodian convention), Khmer digits and Excel serials. */
export function parseDate(raw: string): string | null {
  const s = raw.replace(/[០-៩]/g, (d) => String(d.charCodeAt(0) - 0x17e0)).trim();
  let y: number, m: number, d: number;
  let hit: RegExpMatchArray | null;
  if ((hit = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/))) [y, m, d] = hit.slice(1, 4).map(Number);
  else if ((hit = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/))) [d, m, y] = hit.slice(1, 4).map(Number);
  else if ((hit = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3,9})\.?[-/ ,]+(\d{4})$/))) {
    d = Number(hit[1]); y = Number(hit[3]);
    m = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(hit[2].slice(0, 3).toLowerCase()) + 1;
  } else if (/^\d{5}$/.test(s)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400_000);
    [y, m, d] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
  } else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

const simplify = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
function matcher<T extends string>(labels: Record<T, string>, extra: Partial<Record<T, string[]>> = {}) {
  const table = new Map<string, T>();
  for (const key of Object.keys(labels) as T[]) for (const alias of [key, labels[key], ...(extra[key] ?? [])]) table.set(simplify(alias), key);
  return (raw: string): T | null => table.get(simplify(raw)) ?? null;
}
export const parseGender = matcher(GENDER, { MALE: ["m", "ប្រុស", "ប"], FEMALE: ["f", "ស្រី", "ស"], OTHER: ["o"] });
export const parseStatus = matcher(STATUS, { DROPPED_OUT: ["dropout", "dropped", "drop"], ACTIVE: ["studying", "current", "enrolled", "កំពុងសិក្សា"], GRADUATED: ["graduate", "alumni", "completed", "បញ្ចប់ការសិក្សា"], TRANSFERRED: ["transfer"], WITHDRAWN: ["withdraw", "withdrew"] });
export const parseMarital = matcher(MARITAL);
export const parseResidence = matcher(RESIDENCE, { URBAN: ["city", "town"], RURAL: ["countryside"] });
export const parseEducation = matcher(EDUCATION, { UPPER_SECONDARY: ["high school", "grade 12", "bac ii", "baccii"], LOWER_SECONDARY: ["grade 9", "secondary school"], BACHELOR: ["bachelor"], ASSOCIATE: ["associate"] });

/** Latin place names are spelled many ways; compare without accents, spaces and unit words. */
export const normalizePlace = (s: string) =>
  simplify(s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/\b(province|capital|city|municipality|district|commune|village|khaet|krong|srok|khan|khum|sangkat|phum)\b/g, " ")
    .replace(/^(រាជធានី|ខេត្ត|ក្រុង|ស្រុក|ខណ្ឌ|ឃុំ|សង្កាត់|ភូមិ)/, ""));

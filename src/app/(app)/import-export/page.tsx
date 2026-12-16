import type { Metadata } from "next";
import { ImportExport } from "./import-export";

export const metadata: Metadata = { title: "Import and export" };
export default function Page() {
  return <ImportExport />;
}

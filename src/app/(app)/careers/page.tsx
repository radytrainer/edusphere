import type { Metadata } from "next";
import { Careers } from "./careers";

export const metadata: Metadata = { title: "Careers" };
export default function Page() {
  return <Careers />;
}

import type { Metadata } from "next";
import { Academics } from "./academics";

export const metadata: Metadata = { title: "Academic setup" };
export default function Page() {
  return <Academics />;
}

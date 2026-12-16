import type { Metadata } from "next";
import { Programs } from "./programs";

export const metadata: Metadata = { title: "Programs and classes" };
export default function Page() {
  return <Programs />;
}

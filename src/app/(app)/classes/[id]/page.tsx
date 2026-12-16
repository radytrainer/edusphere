import type { Metadata } from "next";
import { ClassView } from "./class-view";

export const metadata: Metadata = { title: "Class" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ClassView id={(await params).id} />;
}

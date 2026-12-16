import type { Metadata } from "next";
import { EditStudent } from "@/components/student-form";

export const metadata: Metadata = { title: "Edit student" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EditStudent id={(await params).id} />;
}

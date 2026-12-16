import type { Metadata } from "next";
import { StudentForm } from "@/components/student-form";

export const metadata: Metadata = { title: "Register student" };
export default async function Page({ searchParams }: { searchParams: Promise<{ generationId?: string }> }) {
  return <StudentForm generationId={(await searchParams).generationId} />;
}

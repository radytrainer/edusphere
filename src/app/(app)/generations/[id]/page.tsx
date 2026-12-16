import type { Metadata } from "next";
import { GenerationView } from "./generation-view";

export const metadata: Metadata = { title: "Generation" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <GenerationView id={(await params).id} />;
}

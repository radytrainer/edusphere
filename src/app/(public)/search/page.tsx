import type { Metadata } from "next";
import { loadPublic } from "../load";
import { Ask } from "./ask";

export const metadata: Metadata = { title: "Search" };
export default async function SearchPage() {
  return <Ask info={(await loadPublic()).info} />;
}

import type { Metadata } from "next";
import { loadPublic } from "../load";
import { Explore } from "./explore";

export const metadata: Metadata = { title: "Student map" };
export default async function ExplorePage() {
  return <Explore info={(await loadPublic()).info} />;
}

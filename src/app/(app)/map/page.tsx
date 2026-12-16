import type { Metadata } from "next";
import { StudentMap } from "./student-map";

export const metadata: Metadata = { title: "Student map" };
export default function Page() {
  return <StudentMap />;
}

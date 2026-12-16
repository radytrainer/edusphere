import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { getSchool } from "@/server/services/admin";

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");
  redirect((await getSchool()).publicPage ? "/explore" : "/login");
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { ChangePassword } from "./change-password";

export const metadata: Metadata = { title: "Change password" };
export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <ChangePassword required={user.mustChangePassword} />;
}

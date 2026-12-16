import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { getSchool } from "@/server/services/admin";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };
export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : "/dashboard");
  return <LoginForm explore={(await getSchool()).publicPage} />;
}

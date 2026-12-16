import { redirect } from "next/navigation";
import { cache } from "react";
import { getCurrentUser } from "@/server/auth";
import { canExplore, exploreInfo } from "@/server/services/public";

/** Everything the visitor pages need. Sends people away when an administrator switched these pages off. */
export const loadPublic = cache(async () => {
  const user = await getCurrentUser();
  if (!(await canExplore())) redirect(user ? "/dashboard" : "/login");
  return { info: await exploreInfo(), signedIn: Boolean(user) };
});

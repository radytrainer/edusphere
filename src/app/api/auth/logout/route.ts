import { route } from "@/server/route";
import { audit } from "@/server/audit";
import { destroySession } from "@/server/auth";

export const POST = route(null, async ({ user }) => {
  await destroySession();
  await audit(null, user, "logout", "session");
}, { allowPasswordChange: true });

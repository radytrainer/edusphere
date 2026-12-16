import { body, publicRoute, clientIp } from "@/server/route";
import { loginSchema } from "@/lib/schemas";
import { audit } from "@/server/audit";
import { createSession, verifyPassword } from "@/server/auth";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { clearRateLimit, rateLimit } from "@/server/rate-limit";

export const POST = publicRoute(async ({ req }) => {
  const { email, password } = await body(req, loginSchema);
  const ip = clientIp(req);
  if (ip !== "direct") await rateLimit(`login-ip:${ip}`, 50, 900);
  await rateLimit(`login:${email}`, 8, 900);
  const user = await db.user.findUnique({ where: { email } });
  const valid = await verifyPassword(password, user?.passwordHash);
  if (!user || !valid || !user.isActive) {
    await audit(null, user, "login_failed", "session", null, { email });
    throw new AppError(401, "Incorrect email or password");
  }
  await clearRateLimit(`login:${email}`);
  await createSession(user.id, { ip, userAgent: req.headers.get("user-agent") ?? undefined });
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit(null, user, "login", "session");
  return { mustChangePassword: user.mustChangePassword };
});

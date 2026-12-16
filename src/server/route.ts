import type { NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { PermissionKey } from "@/lib/permissions";
import { can, getCurrentUser, type CurrentUser } from "./auth";
import { AppError, badRequest } from "./errors";

type Params = Record<string, string>;
type PublicCtx = { req: NextRequest; params: Params; search: URLSearchParams };
type Ctx = PublicCtx & { user: CurrentUser };

export function errorResponse(e: unknown): Response {
  if (e instanceof AppError) return Response.json({ error: e.message, fields: e.fields }, { status: e.status });
  if (e instanceof z.ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of e.issues) fields[issue.path.join(".")] ??= issue.message;
    return Response.json({ error: "Please check the highlighted fields.", fields }, { status: 400 });
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return Response.json({ error: "A record with the same unique value already exists." }, { status: 409 });
    // P2007/P2023: a malformed id in the URL.
    if (["P2025", "P2007", "P2023"].includes(e.code)) return Response.json({ error: "Record not found" }, { status: 404 });
    if (e.code === "P2003") return Response.json({ error: "This record is linked to other records that are missing or still in use." }, { status: 409 });
  }
  console.error(e);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

/** Session cookies are SameSite=Lax; the Origin check covers the rest of CSRF. */
function assertSameOrigin(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  const allowed = [process.env.APP_URL && new URL(process.env.APP_URL).host, req.headers.get("host")];
  if (!origin || !URL.canParse(origin) || !allowed.includes(new URL(origin).host)) throw new AppError(403, "Cross-site request blocked");
}

const respond = (result: unknown) =>
  result instanceof Response ? result : Response.json(result ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });

export function publicRoute(handler: (ctx: PublicCtx) => Promise<unknown>) {
  return async (req: NextRequest, ctx: { params: Promise<unknown> }) => {
    try {
      assertSameOrigin(req);
      return respond(await handler({ req, params: ((await ctx.params) ?? {}) as Params, search: req.nextUrl.searchParams }));
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Wraps a handler with authentication, permission (any of `keys`), CSRF and error handling. */
export function route(keys: PermissionKey | PermissionKey[] | null, handler: (ctx: Ctx) => Promise<unknown>, opts: { allowPasswordChange?: boolean } = {}) {
  return publicRoute(async (ctx) => {
    const user = await getCurrentUser();
    if (!user) throw new AppError(401, "Please sign in");
    if (user.mustChangePassword && !opts.allowPasswordChange) throw new AppError(403, "Change your password first");
    if (keys && !can(user, ...(Array.isArray(keys) ? keys : [keys]))) throw new AppError(403, "You do not have permission to do this");
    return handler({ ...ctx, user });
  });
}

export async function body<T extends z.ZodType>(req: NextRequest, schema: T): Promise<z.output<T>> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw badRequest("Invalid request body");
  }
  return schema.parse(json);
}

export function pageParams(search: URLSearchParams, maxSize = 100) {
  const num = (key: string, fallback: number) => {
    const n = Number(search.get(key) ?? fallback);
    return Number.isInteger(n) && n > 0 ? n : fallback;
  };
  const page = num("page", 1), pageSize = Math.min(num("pageSize", 20), maxSize);
  return { info: { page, pageSize }, range: { skip: (page - 1) * pageSize, take: pageSize } };
}

export function clientIp(req: NextRequest) {
  return (process.env.TRUST_PROXY === "true" && req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()) || "direct";
}

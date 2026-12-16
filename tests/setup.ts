import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "pg";
import { ADMIN, BASE, DATABASE_URL, PORT } from "./config";

export default async function setup() {
  if (!existsSync(".next/BUILD_ID")) throw new Error("Run `npm run build` first, or use `npm test`");
  const name = new URL(DATABASE_URL).pathname.slice(1), maintenance = new URL(DATABASE_URL);
  maintenance.pathname = "/postgres";
  const client = new Client({ connectionString: maintenance.toString() });
  await client.connect();
  await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await client.query(`CREATE DATABASE "${name}"`);
  await client.end();

  const uploads = mkdtempSync(join(tmpdir(), "edusphere-test-"));
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production", DATABASE_URL, APP_URL: BASE, UPLOAD_DIR: uploads, TRUST_PROXY: "false", ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password };
  const node = (args: string[]) => execFileSync(process.execPath, args, { env, stdio: "pipe" });
  node(["node_modules/prisma/build/index.js", "migrate", "deploy"]);
  node(["node_modules/tsx/dist/cli.mjs", "prisma/seed.ts"]);

  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; ; i++) {
    if (server.exitCode !== null) throw new Error(`The server did not start. Is port ${PORT} in use?`);
    if (await fetch(`${BASE}/api/health`).then((r) => r.ok, () => false)) break;
    if (i > 100) throw new Error("The server did not become ready");
    await new Promise((r) => setTimeout(r, 200));
  }
  return () => {
    server.kill();
    rmSync(uploads, { recursive: true, force: true });
  };
}

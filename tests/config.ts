import "dotenv/config";

const url = new URL(process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? "postgresql://localhost/edusphere");
// Never the development database: the setup drops and recreates this one.
if (!url.pathname.endsWith("_test")) url.pathname += "_test";
export const DATABASE_URL = url.toString();
export const PORT = Number(process.env.TEST_PORT ?? 3999);
export const BASE = `http://localhost:${PORT}`;
export const ADMIN = { email: "admin@test.local", password: "Test-admin-password-1" };

import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // Read leniently: `prisma generate` runs during image builds, where no database exists.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});

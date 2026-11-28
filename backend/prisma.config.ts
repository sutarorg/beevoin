import { defineConfig } from "prisma/config";

/**
 * Migrations use DIRECT_URL (Supabase direct connection or session pooler on :5432) as the `postgres` owner.
 * The running API uses DATABASE_URL (Supavisor transaction pooler on :6543) as the least-privilege `beevo_api` role.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DIRECT_URL ?? "" },
});

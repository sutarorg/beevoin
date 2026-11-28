// Local PostgreSQL 17 for development and tests (no Docker in this environment).
// Usage: node scripts/local-db.mjs start|stop|reset   — data in .pgdata, port from LOCAL_PG_PORT (default 5498).
import EmbeddedPostgres from "embedded-postgres";
import { existsSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import pg from "pg";

const port = Number(process.env.LOCAL_PG_PORT ?? 5498);
const dir = new URL("../.pgdata", import.meta.url).pathname;
const db = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "postgres", port, persistent: true, onLog: () => {}, onError: () => {} });
const cmd = process.argv[2];

if (cmd === "reset" && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
if (cmd === "start" || cmd === "reset") {
  const fresh = !existsSync(dir);
  if (fresh) await db.initialise();
  await db.start();
  if (fresh) {
    await db.createDatabase("beevo");
    const c = new pg.Client({ connectionString: `postgres://postgres:postgres@127.0.0.1:${port}/beevo` });
    await c.connect();
    await c.query(await readFile(new URL("./supabase-shim.sql", import.meta.url), "utf8"));
    await c.end();
  }
  console.log(`postgres ready on ${port}`);
  // keep running until killed
  process.on("SIGTERM", async () => { await db.stop(); process.exit(0); });
  process.on("SIGINT", async () => { await db.stop(); process.exit(0); });
  setInterval(() => {}, 1 << 30);
} else if (cmd === "stop") {
  await db.stop().catch(() => {});
}

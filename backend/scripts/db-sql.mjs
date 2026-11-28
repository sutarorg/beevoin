// Run one SQL statement against DIRECT_URL and print rows as JSON (local tooling; no psql in this sandbox).
import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();
try { const r = await c.query(process.argv[2]); console.log(JSON.stringify(Array.isArray(r) ? r.map((x) => x.rows) : r.rows)); }
catch (e) { console.error(e.message); process.exitCode = 1; }
finally { await c.end(); }

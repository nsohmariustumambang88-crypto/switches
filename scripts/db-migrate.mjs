// Applies db/migrations/*.sql in order, once each, as the database OWNER.
// Usage: npm run db:migrate   (needs DATABASE_URL_UNPOOLED in .env.local — the
// owner role on a direct connection. The site itself never uses this role.)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) {
  console.error("DATABASE_URL_UNPOOLED is empty in .env.local (Neon → Connect → owner role, pooling OFF).");
  process.exit(1);
}

const sql = postgres(url, { ssl: "require", max: 1, onnotice: (n) => console.log("  notice:", n.message) });
const dir = join(process.cwd(), "db", "migrations");

try {
  await sql`create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())`;
  const done = new Set((await sql`select name from _migrations`).map((r) => r.name));
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (done.has(f)) {
      console.log(`skip  ${f}`);
      continue;
    }
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(join(dir, f), "utf8"));
      await tx`insert into _migrations (name) values (${f})`;
    });
    console.log(`apply ${f}`);
  }
  // Grants are re-applied on every run so new tables never stay open by accident.
  await sql.unsafe(readFileSync(join(dir, "0002_security.sql"), "utf8"));
  console.log("migrations up to date; store_app grants re-applied");
} catch (e) {
  console.error("migration failed:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}

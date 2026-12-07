// Promotes an existing customer account to admin (and signs it out everywhere,
// so its next session carries the new role). Usage: npm run db:make-admin -- you@example.com
import postgres from "postgres";

process.loadEnvFile(".env.local");
const email = process.argv[2];
if (!email || !process.env.DATABASE_URL) {
  console.error("Usage: npm run db:make-admin -- <email>   (needs DATABASE_URL in .env.local)");
  process.exit(1);
}
const sql = postgres(process.env.DATABASE_URL, { ssl: "require", max: 1, prepare: false });
try {
  const rows = await sql`update users set role = 'admin', session_version = session_version + 1 where email = lower(${email}) returning id`;
  console.log(rows.length ? `${email} is now an admin` : `No account found for ${email} — sign up at /welcome first.`);
} finally {
  await sql.end();
}

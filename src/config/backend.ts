/**
 * Browser-safe backend flag. NEXT_PUBLIC_ACCOUNTS=1 is set alongside
 * DATABASE_URL once Neon is connected, so the client knows accounts, server
 * orders and synced favorites are available (the DB URL itself never reaches
 * the browser).
 */
export const accountsEnabled = process.env.NEXT_PUBLIC_ACCOUNTS === "1";

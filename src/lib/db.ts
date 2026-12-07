/**
 * Neon Postgres access (server only).
 *
 * The site connects with DATABASE_URL: the least-privilege `store_app` role
 * through Neon's connection pooler. It can read and write rows but cannot
 * change the schema (see db/migrations/0002_security.sql). Every query is a
 * parameterized tagged template — values are never spliced into SQL text.
 *
 * Timestamps come back as ISO strings and DATE columns as YYYY-MM-DD strings,
 * so rows serialize cleanly through "use cache" and JSON responses.
 */
import postgres from "postgres";

/** True once DATABASE_URL is set. Without it the store runs on its built-in data (demo mode). */
export const hasDatabase = Boolean(process.env.DATABASE_URL);

function connect() {
  return postgres(process.env.DATABASE_URL ?? "", {
    ssl: "require",
    max: 3, // a few per serverless instance; the Neon pooler multiplexes the rest
    idle_timeout: 20,
    connect_timeout: 15,
    prepare: false, // Neon's pooler runs PgBouncer in transaction mode
    onnotice: () => {},
    types: {
      timestamp: {
        to: 1184,
        from: [1114, 1184],
        serialize: (x: string | Date) => (x instanceof Date ? x.toISOString() : x),
        parse: (x: string) => new Date(x).toISOString(),
      },
      day: {
        to: 1082,
        from: [1082],
        serialize: (x: string) => x,
        parse: (x: string) => x,
      },
    },
  });
}

export type Db = ReturnType<typeof connect>;

// One client per server instance (and per dev-server reload).
const g = globalThis as unknown as { __storeDb?: Db };

export function db(): Db {
  if (!hasDatabase) throw new Error("DATABASE_URL is not configured");
  g.__storeDb ??= connect();
  return g.__storeDb;
}

/** Postgres unique-violation check for friendly 409/400 messages. */
export const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "23505";

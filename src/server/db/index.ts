import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { env } from "../env";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { __tafraDb?: ReturnType<typeof drizzle<typeof schema>> };

function make() {
  const client = createClient({ url: env.DATABASE_URL, authToken: env.DATABASE_AUTH_TOKEN });
  // SQLite only enforces foreign keys when asked to.
  if (env.DATABASE_URL.startsWith("file:")) void client.execute("PRAGMA foreign_keys = ON");
  return drizzle(client, { schema });
}

export const db = globalForDb.__tafraDb ?? make();
if (env.NODE_ENV !== "production") globalForDb.__tafraDb = db;
export type DB = typeof db;
export { schema };

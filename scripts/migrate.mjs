// Applies SQL migrations in ./drizzle. Plain JS so it also runs inside the production Docker image.
import { mkdirSync } from "node:fs";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import bcrypt from "bcryptjs";

try { process.loadEnvFile?.(".env"); } catch {}
const url = process.env.DATABASE_URL ?? "file:./data/tafra.db";
if (url.startsWith("file:")) {
  const dir = url.slice(5).split("/").slice(0, -1).join("/");
  if (dir) mkdirSync(dir, { recursive: true });
}
const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
try {
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("✓ migrations applied:", url.replace(/\/\/.*@/, "//***@"));

  // First-run bootstrap: create the initial admin when the users table is empty.
  const { rows } = await client.execute("select count(*) as c from users");
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD;
  if (Number(rows[0].c) === 0 && email && password) {
    if (password.length < 10) throw new Error("INITIAL_ADMIN_PASSWORD must be at least 10 characters");
    await client.execute({
      sql: "insert into users (name, email, password_hash, role) values (?, ?, ?, 'admin')",
      args: ["مدير النظام", email, await bcrypt.hash(password, 12)],
    });
    console.log(`✓ initial admin created: ${email}`);
  }
} finally {
  client.close();
}

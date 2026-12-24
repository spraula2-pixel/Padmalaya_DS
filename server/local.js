import EmbeddedPostgres from "embedded-postgres";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
mkdirSync(".local", { recursive: true });
const file = ".local/password";
if (!existsSync(file)) writeFileSync(file, randomBytes(24).toString("hex"));
const password = readFileSync(file, "utf8");
const pg = new EmbeddedPostgres({
  databaseDir: process.cwd() + "/.local/pg",
  user: "postgres",
  password,
  port: 55433,
  persistent: true,
  authMethod: "scram-sha-256",
  initdbFlags: ["--encoding=UTF8"],
});
if (!existsSync(".local/pg/PG_VERSION")) await pg.initialise();
await pg.start();
if (!existsSync(".env"))
  writeFileSync(
    ".env",
    "DATABASE_URL=postgresql://postgres:" +
      password +
      "@127.0.0.1:55433/postgres\nWEB_ORIGIN=http://localhost:5173\n",
  );
process.on("SIGINT", async () => {
  await pg.stop();
  process.exit();
});

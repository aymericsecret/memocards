import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const backendDir = join(dirname(fileURLToPath(import.meta.url)), "..");

export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgres://memocards:memocards@localhost:5432/memocards_test?sslmode=disable";

/** Creates the test database if needed and applies every migration once per run. */
export default async function setup() {
  const url = new URL(testDatabaseUrl);
  const databaseName = url.pathname.slice(1);
  const adminUrl = new URL(testDatabaseUrl);
  adminUrl.pathname = "/postgres";

  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const exists = await admin.query("select 1 from pg_database where datname = $1", [
      databaseName
    ]);
    if (exists.rowCount === 0) {
      await admin.query(`create database "${databaseName.replace(/"/g, '""')}"`);
    }
  } finally {
    await admin.end();
  }

  execFileSync(
    "npx",
    [
      "dbmate",
      "--url",
      testDatabaseUrl,
      "--migrations-dir",
      "db/migrations",
      "--no-dump-schema",
      "up"
    ],
    { cwd: backendDir, stdio: "inherit" }
  );
}

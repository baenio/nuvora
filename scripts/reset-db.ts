import "dotenv/config";

import { Client } from "pg";

async function main(): Promise<void> {
  if (!process.argv.includes("--force")) {
    throw new Error("This script drops the public schema. Re-run with --force.");
  }

  const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL is required.");
  }

  const client = new Client({ connectionString });
  await client.connect();

  await client.query("DROP SCHEMA IF EXISTS public CASCADE");
  await client.query("CREATE SCHEMA public");
  await client.query("GRANT ALL ON SCHEMA public TO public");

  await client.end();
  console.log("Database schema reset.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

import "server-only";

import { ZenStackClient } from "@zenstackhq/orm";
import { PostgresDialect } from "@zenstackhq/orm/dialects/postgres";
import { PolicyPlugin } from "@zenstackhq/plugin-policy";
import { Pool } from "pg";
import { schema } from "@/zenstack/schema";
import { getServerEnv } from "./env";

type GlobalWithPool = typeof globalThis & {
  __notebooklmPool?: Pool;
};

function getPool(): Pool {
  const globalStore = globalThis as GlobalWithPool;
  if (globalStore.__notebooklmPool) {
    return globalStore.__notebooklmPool;
  }

  const pool = new Pool({
    connectionString: getServerEnv().DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  });

  if (process.env.NODE_ENV !== "production") {
    globalStore.__notebooklmPool = pool;
  }

  return pool;
}

function createUnprotectedClient() {
  return new ZenStackClient(schema, {
    dialect: new PostgresDialect({ pool: getPool() }),
  });
}

type AppClient = ReturnType<typeof createUnprotectedClient>;

let cachedRaw: AppClient | null = null;
let cachedPolicy: AppClient | null = null;

export function getRawDb(): AppClient {
  if (!cachedRaw) {
    cachedRaw = createUnprotectedClient();
  }
  return cachedRaw;
}

export function getPolicyDb(): AppClient {
  if (!cachedPolicy) {
    cachedPolicy = getRawDb().$use(new PolicyPlugin());
  }
  return cachedPolicy;
}

export type AuthenticatedUser = {
  id: string;
  kind: string;
};

export function getUserDb(user: AuthenticatedUser): AppClient {
  return getPolicyDb().$setAuth({
    id: user.id,
    role: user.kind,
    shareToken: null,
  });
}

export function getShareDb(shareToken: string): AppClient {
  return getPolicyDb().$setAuth({
    id: null,
    role: "GUEST",
    shareToken,
  });
}

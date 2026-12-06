import "server-only";

import { z } from "zod";

const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL fehlt."),
  DATABASE_URL_UNPOOLED: z.string().min(1).optional(),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET muss mindestens 32 Zeichen lang sein."),
  AI_GATEWAY_API_KEY: z.string().min(1).optional(),
  AWS_ACCESS_KEY_ID: z.string().min(1, "AWS_ACCESS_KEY_ID fehlt."),
  AWS_SECRET_ACCESS_KEY: z.string().min(1, "AWS_SECRET_ACCESS_KEY fehlt."),
  AWS_ENDPOINT_URL_S3: z.string().url("AWS_ENDPOINT_URL_S3 ist ungültig."),
  AWS_REGION: z.string().min(1, "AWS_REGION fehlt."),
  NEON_STORAGE_BUCKET: z.string().min(1).default("nuvora"),
  NEXT_PUBLIC_APP_URL: z.string().min(1).optional(),
  VERCEL_OIDC_TOKEN: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cached) {
    return cached;
  }

  const parsed = serverEnvSchema.safeParse(process.env);

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => issue.message).join(" ");
    throw new Error(`Ungültige Server-Konfiguration: ${details}`);
  }

  cached = parsed.data;
  return cached;
}

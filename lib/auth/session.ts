import "server-only";

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { SESSION_COOKIE_NAME, SESSION_ROTATE_AFTER_MS, SESSION_TTL_MS } from "@/lib/constants";
import { getRawDb } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import type { User } from "@/zenstack/models";

export type SessionUser = Pick<User, "id" | "kind" | "displayName" | "createdAt">;

type SessionRecord = {
  id: string;
  token: string;
};

function sign(value: string): string {
  return createHmac("sha256", getServerEnv().SESSION_SECRET).update(value).digest("base64url");
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
}

function createCookieValue(sessionId: string, token: string): string {
  const payload = `${sessionId}.${token}`;
  return `${payload}.${sign(payload)}`;
}

function parseCookieValue(value: string | undefined): SessionRecord | null {
  if (!value) {
    return null;
  }

  const parts = value.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [sessionId, token, signature] = parts;
  if (!sessionId || !token || !signature) {
    return null;
  }

  const expected = sign(`${sessionId}.${token}`);
  if (!safeEqual(signature, expected)) {
    return null;
  }

  return { id: sessionId, token };
}

function parseCookieHeader(header: string | null): SessionRecord | null {
  if (!header) {
    return null;
  }

  for (const entry of header.split(";")) {
    const [rawName, ...rawValue] = entry.trim().split("=");
    if (rawName === SESSION_COOKIE_NAME) {
      return parseCookieValue(decodeURIComponent(rawValue.join("=")));
    }
  }

  return null;
}

async function resolveSession(record: SessionRecord | null): Promise<SessionUser | null> {
  if (!record) {
    return null;
  }

  const session = await getRawDb().session.findUnique({
    where: { id: record.id },
    include: { user: true },
  });

  if (!session || session.revokedAt) {
    return null;
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    return null;
  }

  if (!safeEqual(session.tokenHash, hashToken(record.token))) {
    return null;
  }

  return {
    id: session.user.id,
    kind: session.user.kind,
    displayName: session.user.displayName,
    createdAt: session.user.createdAt,
  };
}

async function setSessionCookie(value: string, expiresAt: Date): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const headerStore = await headers();
  const userAgent = headerStore.get("user-agent")?.slice(0, 300) ?? null;

  const session = await getRawDb().session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
      lastUsedAt: new Date(),
      userAgent,
    },
  });

  await setSessionCookie(createCookieValue(session.id, token), expiresAt);
  return session.id;
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const record = parseCookieValue(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  return resolveSession(record);
}

export const getCachedUser = cache(async (): Promise<SessionUser | null> => getCurrentUser());

export async function getSessionUserFromRequest(request: Request): Promise<SessionUser | null> {
  const record = parseCookieHeader(request.headers.get("cookie"));
  return resolveSession(record);
}

export async function rotateSessionIfNeeded(user: SessionUser): Promise<SessionUser> {
  const cookieStore = await cookies();
  const record = parseCookieValue(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!record) {
    return user;
  }

  const session = await getRawDb().session.findUnique({ where: { id: record.id } });
  if (!session || session.revokedAt) {
    return user;
  }

  const now = Date.now();
  if (now - session.lastUsedAt.getTime() < SESSION_ROTATE_AFTER_MS) {
    return user;
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now + SESSION_TTL_MS);

  await getRawDb().session.update({
    where: { id: session.id },
    data: {
      tokenHash: hashToken(token),
      lastUsedAt: new Date(now),
      expiresAt,
    },
  });

  await setSessionCookie(createCookieValue(session.id, token), expiresAt);
  return user;
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const record = parseCookieValue(cookieStore.get(SESSION_COOKIE_NAME)?.value);

  if (record) {
    await getRawDb().session.updateMany({
      where: { id: record.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function touchSession(): Promise<SessionUser | null> {
  const user = await getCurrentUser();
  if (!user) {
    return null;
  }
  return rotateSessionIfNeeded(user);
}

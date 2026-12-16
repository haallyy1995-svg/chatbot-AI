import crypto from "crypto";
import type { NextRequest } from "next/server";
import { getServerConfig } from "@/lib/config";
import type { AuthSession, UserRole } from "@/types/chat";

export const SESSION_COOKIE_NAME = "sobatku_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 jam

const DEV_EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");

function getSigningKey(): string | null {
  const cfg = getServerConfig();
  if (cfg.sessionSecret && cfg.sessionSecret.length >= 16) {
    return cfg.sessionSecret;
  }
  if (cfg.isProduction) {
    return null;
  }
  return DEV_EPHEMERAL_SECRET;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signSessionToken(session: AuthSession): string {
  const key = getSigningKey();
  if (!key) {
    throw new Error(
      "SESSION_SECRET belum dikonfigurasi pada environment production."
    );
  }
  const payload = Buffer.from(JSON.stringify(session), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", key)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): AuthSession | null {
  if (!token) return null;
  const key = getSigningKey();
  if (!key) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", key)
    .update(payload)
    .digest("base64url");

  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as AuthSession;
    if (
      !parsed ||
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt < Date.now()
    ) {
      return null;
    }
    if (!["public", "asn", "admin"].includes(parsed.role)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function createSessionPayload(
  role: Exclude<UserRole, "public">,
  username: string
): AuthSession {
  const now = Date.now();
  return {
    role,
    username,
    issuedAt: now,
    expiresAt: now + SESSION_TTL_SECONDS * 1000,
  };
}

export function getSessionFromRequest(req: NextRequest): AuthSession | null {
  const cookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(cookie);
}

export function getRoleFromRequest(req: NextRequest): UserRole {
  const session = getSessionFromRequest(req);
  return session?.role ?? "public";
}

export function verifyAdminCredentials(
  username: string,
  password: string
): boolean {
  const cfg = getServerConfig();
  if (!cfg.adminUsername || !cfg.adminPassword) {
    return false;
  }
  return safeEqual(username, cfg.adminUsername) && safeEqual(password, cfg.adminPassword);
}

export function verifyAsnAccessCode(accessCode: string): boolean {
  const cfg = getServerConfig();
  if (!cfg.asnAccessCode) {
    return false;
  }
  return safeEqual(accessCode, cfg.asnAccessCode);
}

export function getSessionCookieOptions(maxAgeSeconds = SESSION_TTL_SECONDS) {
  const cfg = getServerConfig();
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: cfg.isProduction,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

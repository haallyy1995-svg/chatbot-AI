import { NextRequest, NextResponse } from "next/server";
import { getServerConfig } from "@/lib/config";
import {
  SESSION_COOKIE_NAME,
  createSessionPayload,
  getSessionCookieOptions,
  getSessionFromRequest,
  signSessionToken,
  verifyAdminCredentials,
  verifyAsnAccessCode,
} from "@/lib/security/auth";
import { logInfo, logWarn } from "@/lib/security/logger";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { AuthLoginSchema } from "@/lib/security/validation";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({
      authenticated: false,
      role: "public",
      username: "Tamu Publik",
    });
  }

  return NextResponse.json({
    authenticated: true,
    role: session.role,
    username: session.username,
    expiresAt: session.expiresAt,
  });
}

export async function POST(req: NextRequest) {
  const cfg = getServerConfig();
  const ip = extractClientIp(req.headers);
  const rate = checkRateLimit(`auth:${ip}`, cfg.rateLimitAuthPerMinute);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan login. Silakan coba lagi sebentar." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Body permintaan harus berupa JSON yang valid." },
      { status: 400 }
    );
  }

  const parsed = AuthLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Input autentikasi tidak valid.",
        details: parsed.error.issues.map((i) => i.message),
      },
      { status: 400 }
    );
  }

  const input = parsed.data;

  if (input.loginType === "admin") {
    if (!cfg.adminUsername || !cfg.adminPassword) {
      return NextResponse.json(
        {
          error:
            "Autentikasi Admin belum dikonfigurasi pada environment server (ADMIN_USERNAME / ADMIN_PASSWORD).",
        },
        { status: 503 }
      );
    }
    if (!verifyAdminCredentials(input.username, input.password)) {
      logWarn("auth_admin_failed", { ip });
      return NextResponse.json(
        { error: "Username atau password Admin salah." },
        { status: 401 }
      );
    }

    const session = createSessionPayload("admin", input.username);
    const token = signSessionToken(session);
    const res = NextResponse.json({
      authenticated: true,
      role: session.role,
      username: session.username,
    });
    res.cookies.set(getSessionCookieOptions().name, token, getSessionCookieOptions());
    logInfo("auth_admin_success", { ip });
    return res;
  }

  if (!cfg.asnAccessCode) {
    return NextResponse.json(
      {
        error:
          "Kode akses ASN belum dikonfigurasi pada environment server (ASN_ACCESS_CODE).",
      },
      { status: 503 }
    );
  }

  if (!verifyAsnAccessCode(input.accessCode)) {
    logWarn("auth_asn_failed", { ip });
    return NextResponse.json(
      { error: "Kode akses ASN tidak valid." },
      { status: 401 }
    );
  }

  const session = createSessionPayload("asn", "ASN Terverifikasi");
  const token = signSessionToken(session);
  const res = NextResponse.json({
    authenticated: true,
    role: session.role,
    username: session.username,
  });
  res.cookies.set(getSessionCookieOptions().name, token, getSessionCookieOptions());
  logInfo("auth_asn_success", { ip });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({
    authenticated: false,
    role: "public",
    username: "Tamu Publik",
  });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    ...getSessionCookieOptions(0),
    maxAge: 0,
  });
  return res;
}

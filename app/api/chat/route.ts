import { NextRequest, NextResponse } from "next/server";
import { getServerConfig } from "@/lib/config";
import {
  AuthorizationError,
  KnowledgeIndexUnavailableError,
  processChatRequest,
} from "@/lib/ai/chat-engine";
import { GeminiApiError, GeminiConfigError } from "@/lib/ai/gemini-client";
import { getRoleFromRequest } from "@/lib/security/auth";
import { logError, logWarn } from "@/lib/security/logger";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { ChatRequestSchema } from "@/lib/security/validation";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const cfg = getServerConfig();
  const ip = extractClientIp(req.headers);
  const rate = checkRateLimit(`chat:${ip}`, cfg.rateLimitChatPerMinute);

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          "Batas permintaan chat tercapai. Silakan tunggu beberapa saat sebelum mengirim pertanyaan kembali.",
      },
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
      { error: "Format permintaan harus berupa JSON yang valid." },
      { status: 400 }
    );
  }

  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Input pertanyaan tidak valid.",
        details: parsed.error.issues.map((issue) => issue.message),
      },
      { status: 400 }
    );
  }

  const role = getRoleFromRequest(req);

  try {
    const result = await processChatRequest({
      question: parsed.data.question,
      mode: parsed.data.mode,
      role,
      history: parsed.data.history,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      logWarn("chat_unauthorized_mode", {
        ip,
        role,
        requestedMode: parsed.data.mode,
      });
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    if (
      error instanceof GeminiConfigError ||
      error instanceof KnowledgeIndexUnavailableError
    ) {
      logWarn("chat_service_unavailable", { reason: error.message });
      return NextResponse.json({ error: error.message }, { status: 503 });
    }

    if (error instanceof GeminiApiError) {
      logError("chat_gemini_api_error", {
        statusCode: error.statusCode,
        message: error.message,
      });
      return NextResponse.json(
        {
          error:
            "Terjadi gangguan saat menghubungi layanan Gemini API. Silakan coba beberapa saat lagi.",
        },
        { status: 502 }
      );
    }

    logError("chat_unexpected_error", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { error: "Terjadi kesalahan internal pada server." },
      { status: 500 }
    );
  }
}

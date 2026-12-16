import { GoogleGenAI } from "@google/genai";
import { getServerConfig } from "@/lib/config";

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}

export class GeminiApiError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = "GeminiApiError";
    this.statusCode = statusCode;
  }
}

export function createGeminiClient(explicitApiKey?: string): GoogleGenAI {
  const apiKey = explicitApiKey?.trim() || getServerConfig().geminiApiKey;
  if (!apiKey) {
    throw new GeminiConfigError(
      "GEMINI_API_KEY belum dikonfigurasi pada environment server."
    );
  }
  return new GoogleGenAI({ apiKey });
}

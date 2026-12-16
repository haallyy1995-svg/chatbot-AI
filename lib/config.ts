export interface ServerConfig {
  geminiApiKey: string | undefined;
  geminiChatModel: string;
  geminiEmbeddingModel: string;
  geminiEmbeddingDimensions: number;
  sessionSecret: string | undefined;
  adminUsername: string | undefined;
  adminPassword: string | undefined;
  asnAccessCode: string | undefined;
  rateLimitChatPerMinute: number;
  rateLimitAuthPerMinute: number;
  publicOnlyDeployment: boolean;
  isProduction: boolean;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getServerConfig(): ServerConfig {
  return {
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
    geminiChatModel:
      process.env.GEMINI_CHAT_MODEL?.trim() || "gemini-2.5-flash",
    geminiEmbeddingModel:
      process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001",
    geminiEmbeddingDimensions: parsePositiveInt(
      process.env.GEMINI_EMBEDDING_DIMENSIONS,
      768
    ),
    sessionSecret: process.env.SESSION_SECRET?.trim() || undefined,
    adminUsername: process.env.ADMIN_USERNAME?.trim() || undefined,
    adminPassword: process.env.ADMIN_PASSWORD?.trim() || undefined,
    asnAccessCode: process.env.ASN_ACCESS_CODE?.trim() || undefined,
    rateLimitChatPerMinute: parsePositiveInt(
      process.env.RATE_LIMIT_CHAT_PER_MINUTE,
      20
    ),
    rateLimitAuthPerMinute: parsePositiveInt(
      process.env.RATE_LIMIT_AUTH_PER_MINUTE,
      10
    ),
    publicOnlyDeployment:
      process.env.PUBLIC_ONLY_DEPLOYMENT?.trim().toLowerCase() === "true",
    isProduction: process.env.NODE_ENV === "production",
  };
}

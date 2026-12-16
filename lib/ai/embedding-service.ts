import { getServerConfig } from "@/lib/config";
import {
  GeminiApiError,
  createGeminiClient,
} from "@/lib/ai/gemini-client";

export interface EmbeddingOptions {
  apiKey?: string;
  model?: string;
  outputDimensionality?: number;
}

const MAX_RETRIES = 3;

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateEmbedding(
  text: string,
  options?: EmbeddingOptions
): Promise<number[]> {
  const cleaned = text.trim();
  if (!cleaned) {
    throw new Error("Teks untuk embedding tidak boleh kosong.");
  }

  const cfg = getServerConfig();
  const model = options?.model || cfg.geminiEmbeddingModel || "gemini-embedding-001";
  const outputDimensionality =
    options?.outputDimensionality || cfg.geminiEmbeddingDimensions || 768;

  const ai = createGeminiClient(options?.apiKey);

  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await ai.models.embedContent({
        model,
        contents: cleaned,
        config: {
          outputDimensionality,
        },
      });

      const values = response.embeddings?.[0]?.values;
      if (!values || values.length === 0) {
        throw new GeminiApiError(
          "Gemini API tidak mengembalikan vektor embedding.",
          502
        );
      }
      return values;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_RETRIES) {
        await sleep(400 * attempt);
      }
    }
  }

  const message =
    lastError instanceof Error ? lastError.message : "Gagal membuat embedding Gemini.";
  throw new GeminiApiError(`Gagal menghasilkan embedding: ${message}`, 502);
}

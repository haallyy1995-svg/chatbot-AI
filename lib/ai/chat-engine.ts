import { getServerConfig } from "@/lib/config";
import {
  GeminiApiError,
  GeminiConfigError,
  createGeminiClient,
} from "@/lib/ai/gemini-client";
import { generateEmbedding } from "@/lib/ai/embedding-service";
import {
  buildContextPrompt,
  buildSystemPrompt,
} from "@/lib/ai/system-prompt";
import {
  getKnowledgeIndex,
  retrieveRelevantChunks,
} from "@/lib/kb/knowledge-engine";
import { canUseChatMode } from "@/lib/security/access-control";
import { logInfo } from "@/lib/security/logger";
import type {
  ChatHistoryItem,
  ChatMode,
  ChatResponsePayload,
  SourceReference,
  UserRole,
} from "@/types/chat";
import type { KnowledgeIndex } from "@/types/knowledge";

export interface ChatEngineDependencies {
  embedQuery?: (text: string) => Promise<number[]>;
  generateAnswer?: (params: {
    model: string;
    systemInstruction: string;
    prompt: string;
    history: ChatHistoryItem[];
  }) => Promise<string>;
  customIndex?: KnowledgeIndex;
}

export class AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export class KnowledgeIndexUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KnowledgeIndexUnavailableError";
  }
}

function sanitizeAnswerText(text: string): string {
  return text
    .replace(/^\s*#{1,6}\s*/gm, "")
    .replace(/^\s*\*\s+/gm, "- ")
    .replace(/\*{1,3}/g, "")
    .replace(/^\s*(?:Fakta Dokumen|Catatan Praktis|Catatan\s*\/\s*Interpretasi AI)\s*:\s*/gim, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function defaultGenerateAnswer(params: {
  model: string;
  systemInstruction: string;
  prompt: string;
  history: ChatHistoryItem[];
}): Promise<string> {
  const ai = createGeminiClient();
  const contents = [
    ...params.history.map((item) => ({
      role: item.role === "assistant" ? ("model" as const) : ("user" as const),
      parts: [{ text: item.content }],
    })),
    {
      role: "user" as const,
      parts: [{ text: params.prompt }],
    },
  ];

  try {
    const response = await ai.models.generateContent({
      model: params.model,
      contents,
      config: {
        systemInstruction: params.systemInstruction,
        temperature: 0.2,
      },
    });
    const text = response.text?.trim();
    if (!text) {
      throw new GeminiApiError("Gemini tidak menghasilkan respons teks.", 502);
    }
    return text;
  } catch (error) {
    if (error instanceof GeminiConfigError || error instanceof GeminiApiError) {
      throw error;
    }
    const message =
      error instanceof Error ? error.message : "Kesalahan Gemini API.";
    throw new GeminiApiError(`Gagal memanggil Gemini API: ${message}`, 502);
  }
}

export async function processChatRequest(
  params: {
    question: string;
    mode: ChatMode;
    role: UserRole;
    history?: ChatHistoryItem[];
  },
  deps?: ChatEngineDependencies
): Promise<ChatResponsePayload> {
  const { question, mode, role, history = [] } = params;

  // 1. Validasi akses di server
  if (!canUseChatMode(role, mode)) {
    throw new AuthorizationError(
      "Akses ditolak: Mode INTERNAL hanya tersedia bagi ASN atau Admin yang telah terautentikasi."
    );
  }

  const index = deps?.customIndex ?? getKnowledgeIndex();
  const activePublishedChunks = index.chunks.filter(
    (c) => c.status === "Published" && (mode === "INTERNAL" || c.accessMode === "PUBLIC")
  );

  if (
    activePublishedChunks.length > 0 &&
    activePublishedChunks.every((c) => !c.embedding || c.embedding.length === 0)
  ) {
    throw new KnowledgeIndexUnavailableError(
      "Indeks pengetahuan belum memiliki vektor embedding (status: " +
        index.embeddingStatus +
        "). Konfigurasikan GEMINI_API_KEY lalu jalankan 'npm run kb:build' sebelum deployment."
    );
  }

  const cfg = getServerConfig();
  const embedFn = deps?.embedQuery ?? ((text: string) => generateEmbedding(text));
  const generateFn = deps?.generateAnswer ?? defaultGenerateAnswer;

  // 2. Embedding pertanyaan
  const queryEmbedding = await embedFn(question);

  // 3. Retrieval maksimal 5 chunk terbaik dengan filter akses server-side
  const sources: SourceReference[] = retrieveRelevantChunks({
    queryEmbedding,
    mode,
    role,
    topK: 5,
    minScore: 0.25,
    customIndex: index,
  });

  // 4. Jika tidak ada dokumen relevan, kembalikan respons aman tanpa memicu halusinasi
  if (sources.length === 0) {
    logInfo("chat_no_source_found", {
      mode,
      role,
      retrievalCount: 0,
    });
    return {
      answer:
        "Halo! Untuk pertanyaan tersebut, datanya belum ditemukan dalam basis pengetahuan resmi kami pada mode " +
        mode +
        ".\n\nAgar bisa dibantu lebih tepat, Anda bisa coba:\n- Menuliskan kata kunci atau nama layanan yang lebih spesifik, atau\n- Menghubungi langsung unit layanan atau pengelola informasi instansi untuk konfirmasi lebih lanjut.\n\nAda pertanyaan lain yang bisa saya bantu?",
      mode,
      sources: [],
      model: cfg.geminiChatModel,
      retrievalCount: 0,
      noSourceFound: true,
    };
  }

  // 5. Kirim konteks ke Gemini dengan prompt ketat
  const systemInstruction = buildSystemPrompt(mode);
  const prompt = buildContextPrompt(question, sources);
  const rawAnswer = await generateFn({
    model: cfg.geminiChatModel,
    systemInstruction,
    prompt,
    history,
  });
  const answer = sanitizeAnswerText(rawAnswer);

  logInfo("chat_completed", {
    mode,
    role,
    retrievalCount: sources.length,
    model: cfg.geminiChatModel,
  });

  return {
    answer,
    mode,
    sources,
    model: cfg.geminiChatModel,
    retrievalCount: sources.length,
    noSourceFound: false,
  };
}

import type { ExtractedDocument, KnowledgeChunk } from "@/types/knowledge";

export const DEFAULT_TARGET_TOKENS = 700;
export const DEFAULT_OVERLAP_TOKENS = 100;

/**
 * Estimasi token sederhana untuk teks bahasa Indonesia/Inggris:
 * 1 kata rata-rata ~1.35 token.
 */
export function estimateTokenCount(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  return Math.ceil(words.length * 1.35);
}

function splitWordsWithOverlap(
  text: string,
  targetTokens: number,
  overlapTokens: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const maxWords = Math.max(50, Math.floor(targetTokens / 1.35));
  const overlapWords = Math.min(
    Math.floor(maxWords / 2),
    Math.max(10, Math.floor(overlapTokens / 1.35))
  );

  if (words.length <= maxWords) {
    return [words.join(" ")];
  }

  const chunks: string[] = [];
  let start = 0;
  while (start < words.length) {
    const end = Math.min(words.length, start + maxWords);
    chunks.push(words.slice(start, end).join(" "));
    if (end >= words.length) break;
    start = Math.max(start + 1, end - overlapWords);
  }

  return chunks;
}

export function chunkExtractedDocument(
  extracted: ExtractedDocument,
  options?: { targetTokens?: number; overlapTokens?: number }
): Omit<KnowledgeChunk, "embedding">[] {
  const targetTokens = options?.targetTokens ?? DEFAULT_TARGET_TOKENS;
  const overlapTokens = options?.overlapTokens ?? DEFAULT_OVERLAP_TOKENS;
  const meta = extracted.metadata;

  const result: Omit<KnowledgeChunk, "embedding">[] = [];
  let chunkCounter = 0;

  // Gabungkan section kecil pada halaman yang sama agar ukuran chunk mendekati target 700 token
  let pendingTexts: string[] = [];
  let pendingPage = extracted.sections[0]?.pageNumber ?? 1;
  let pendingSection = extracted.sections[0]?.sectionOrArticle ?? "Umum";

  const flushPending = () => {
    const combined = pendingTexts.join("\n\n").trim();
    if (!combined) return;
    const pieces = splitWordsWithOverlap(combined, targetTokens, overlapTokens);
    for (const piece of pieces) {
      result.push({
        id: `${meta.documentId}_c${chunkCounter}`,
        documentId: meta.documentId,
        documentName: meta.documentName,
        category: meta.category,
        accessMode: meta.accessMode,
        documentNumber: meta.documentNumber,
        version: meta.version,
        effectiveDate: meta.effectiveDate,
        status: meta.status,
        unitKerja: meta.unitKerja,
        pageNumber: pendingPage,
        sectionOrArticle: pendingSection,
        chunkIndex: chunkCounter,
        tokenEstimate: estimateTokenCount(piece),
        content: piece,
      });
      chunkCounter += 1;
    }
    pendingTexts = [];
  };

  for (const section of extracted.sections) {
    const candidate = [...pendingTexts, section.text].join("\n\n");
    const pageChanged = section.pageNumber !== pendingPage;

    if (
      pendingTexts.length > 0 &&
      (pageChanged || estimateTokenCount(candidate) > targetTokens)
    ) {
      flushPending();
      pendingPage = section.pageNumber;
      pendingSection = section.sectionOrArticle;
    } else if (pendingTexts.length === 0) {
      pendingPage = section.pageNumber;
      pendingSection = section.sectionOrArticle;
    } else if (pendingSection !== section.sectionOrArticle) {
      pendingSection = `${pendingSection}; ${section.sectionOrArticle}`.slice(
        0,
        140
      );
    }

    pendingTexts.push(section.text);
  }

  flushPending();
  return result;
}

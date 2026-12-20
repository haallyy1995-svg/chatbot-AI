import fs from "fs";
import os from "os";
import path from "path";
import kbIndexRaw from "@/src/generated/kb-index.json";
import { getServerConfig } from "@/lib/config";
import { cosineSimilarity } from "@/lib/kb/similarity";
import { isChunkEligibleForRag } from "@/lib/security/access-control";
import type { ChatMode, SourceReference, UserRole } from "@/types/chat";
import type {
  KnowledgeChunk,
  KnowledgeDocumentSummary,
  KnowledgeIndex,
} from "@/types/knowledge";

const fallbackIndex = kbIndexRaw as unknown as KnowledgeIndex;
let cachedDiskIndex: KnowledgeIndex | null = null;
let cachedMtimeMs = -1;

export function getRuntimeOverlayRoot(): string {
  return path.join(os.tmpdir(), "hallo-sobatku-kb");
}

export function getKnowledgeIndexPath(projectRoot = process.cwd()): string {
  if (projectRoot === process.cwd()) {
    const overlayPath = path.join(
      getRuntimeOverlayRoot(),
      "src",
      "generated",
      "kb-index.json"
    );
    if (fs.existsSync(overlayPath)) {
      return overlayPath;
    }
  }
  return path.join(projectRoot, "src", "generated", "kb-index.json");
}

export function invalidateKnowledgeIndexCache(): void {
  cachedDiskIndex = null;
  cachedMtimeMs = -1;
}

function loadLiveKnowledgeIndex(): KnowledgeIndex {
  try {
    const indexPath = getKnowledgeIndexPath();
    const stat = fs.statSync(indexPath);
    if (cachedDiskIndex && stat.mtimeMs === cachedMtimeMs) {
      return cachedDiskIndex;
    }
    const raw = fs.readFileSync(indexPath, "utf8");
    const parsed = JSON.parse(raw) as KnowledgeIndex;
    cachedDiskIndex = parsed;
    cachedMtimeMs = stat.mtimeMs;
    return parsed;
  } catch {
    return fallbackIndex;
  }
}

export function getKnowledgeIndex(): KnowledgeIndex {
  const rawIndex = loadLiveKnowledgeIndex();
  const cfg = getServerConfig();
  if (!cfg.publicOnlyDeployment) {
    return rawIndex;
  }

  // Jika deployment ditandai khusus publik, saring dokumen & chunk INTERNAL
  const publicDocs = rawIndex.documents.filter(
    (doc) => doc.accessMode === "PUBLIC"
  );
  const publicChunks = rawIndex.chunks.filter(
    (chunk) => chunk.accessMode === "PUBLIC"
  );

  return {
    ...rawIndex,
    totalDocuments: publicDocs.length,
    publishedDocuments: publicDocs.filter((d) => d.status === "Published").length,
    inactiveDocuments: publicDocs.filter((d) => d.status !== "Published").length,
    totalChunks: publicChunks.length,
    documents: publicDocs,
    chunks: publicChunks,
  };
}

export function listDocumentsForAdmin(
  customIndex?: KnowledgeIndex
): KnowledgeDocumentSummary[] {
  const index = customIndex ?? getKnowledgeIndex();
  return index.documents;
}

export function getDocumentDetailForAdmin(
  documentId: string,
  customIndex?: KnowledgeIndex
): {
  document: KnowledgeDocumentSummary;
  chunks: Omit<KnowledgeChunk, "embedding">[];
} | null {
  const index = customIndex ?? getKnowledgeIndex();
  const document = index.documents.find((d) => d.documentId === documentId);
  if (!document) return null;

  const chunks = index.chunks
    .filter((c) => c.documentId === documentId)
    .map(({ embedding: _embedding, ...rest }) => {
      void _embedding;
      return rest;
    });

  return { document, chunks };
}

export interface RetrieveChunksOptions {
  queryEmbedding: number[];
  mode: ChatMode;
  role: UserRole;
  topK?: number;
  minScore?: number;
  customIndex?: KnowledgeIndex;
}

export function retrieveRelevantChunks(
  options: RetrieveChunksOptions
): SourceReference[] {
  const {
    queryEmbedding,
    mode,
    role,
    topK = 5,
    minScore = 0.25,
    customIndex,
  } = options;

  const index = customIndex ?? getKnowledgeIndex();
  const cappedTopK = Math.min(5, Math.max(1, topK));

  const scored: SourceReference[] = [];

  for (const chunk of index.chunks) {
    if (
      !isChunkEligibleForRag({
        chunkAccessMode: chunk.accessMode,
        chunkStatus: chunk.status,
        requestedMode: mode,
        role,
      })
    ) {
      continue;
    }

    if (!chunk.embedding || chunk.embedding.length === 0) {
      continue;
    }

    const score = cosineSimilarity(queryEmbedding, chunk.embedding);
    if (score < minScore) {
      continue;
    }

    scored.push({
      chunkId: chunk.id,
      documentId: chunk.documentId,
      documentName: chunk.documentName,
      documentNumber: chunk.documentNumber,
      category: chunk.category,
      accessMode: chunk.accessMode,
      version: chunk.version,
      effectiveDate: chunk.effectiveDate,
      unitKerja: chunk.unitKerja,
      pageNumber: chunk.pageNumber,
      sectionOrArticle: chunk.sectionOrArticle,
      similarityScore: Number(score.toFixed(4)),
      excerpt: chunk.content,
    });
  }

  scored.sort((a, b) => b.similarityScore - a.similarityScore);
  return scored.slice(0, cappedTopK);
}

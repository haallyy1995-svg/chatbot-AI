import fs from "fs/promises";
import path from "path";
import { generateEmbedding } from "@/lib/ai/embedding-service";
import {
  DEFAULT_OVERLAP_TOKENS,
  DEFAULT_TARGET_TOKENS,
  chunkExtractedDocument,
} from "@/lib/kb/chunker";
import { extractDocumentFromManifest } from "@/lib/kb/document-parser";
import type {
  FailedDocumentReport,
  IndexEmbeddingStatus,
  KnowledgeChunk,
  KnowledgeDocumentSummary,
  KnowledgeIndex,
} from "@/types/knowledge";
import { loadAndValidateManifest, loadEnvLocalIfPresent } from "./manifest-schema";

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 768;

async function main() {
  const projectRoot = process.cwd();
  await loadEnvLocalIfPresent(projectRoot);

  const allowUnembedded = process.argv.includes("--allow-unembedded");
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey && !allowUnembedded) {
    console.error(
      "ERROR: GEMINI_API_KEY belum diset. Set GEMINI_API_KEY di .env.local untuk membuat embedding gemini-embedding-001 (768 dimensi).\n" +
        "Untuk membangun struktur indeks tanpa vektor embedding (hanya untuk verifikasi build/dashboard), jalankan:\n" +
        "  npm run kb:build -- --allow-unembedded"
    );
    process.exit(1);
  }

  const manifest = await loadAndValidateManifest(projectRoot);

  const documentsSummary: KnowledgeDocumentSummary[] = [];
  const allChunks: KnowledgeChunk[] = [];
  const failedDocuments: FailedDocumentReport[] = [];
  const now = new Date().toISOString();

  for (const doc of manifest.documents) {
    if (doc.status !== "Published") {
      documentsSummary.push({
        ...doc,
        chunkCount: 0,
        updatedAt: now,
        processingStatus: "skipped_inactive",
        ocrUsed: false,
      });
      console.info(`[SKIP] ${doc.documentId} (${doc.status})`);
      continue;
    }

    try {
      const extracted = await extractDocumentFromManifest(doc, projectRoot);
      const rawChunks = chunkExtractedDocument(extracted, {
        targetTokens: DEFAULT_TARGET_TOKENS,
        overlapTokens: DEFAULT_OVERLAP_TOKENS,
      });

      const docChunks: KnowledgeChunk[] = [];
      for (const chunk of rawChunks) {
        let embedding: number[] = [];
        if (apiKey) {
          embedding = await generateEmbedding(chunk.content, {
            apiKey,
            model: EMBEDDING_MODEL,
            outputDimensionality: EMBEDDING_DIMENSIONS,
          });
        }
        docChunks.push({
          ...chunk,
          embedding,
        });
      }

      allChunks.push(...docChunks);
      documentsSummary.push({
        ...doc,
        chunkCount: docChunks.length,
        updatedAt: now,
        processingStatus: "indexed",
        ocrUsed: extracted.ocrUsed,
        ocrNote: extracted.ocrNote,
      });

      console.info(
        `[OK] ${doc.documentId} (${doc.accessMode}) -> ${docChunks.length} chunks` +
          (apiKey ? " [embedded]" : " [unembedded]")
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      failedDocuments.push({
        documentId: doc.documentId,
        documentName: doc.documentName,
        filePath: doc.filePath,
        reason,
      });
      documentsSummary.push({
        ...doc,
        chunkCount: 0,
        updatedAt: now,
        processingStatus: "failed",
        errorMessage: reason,
        ocrUsed: false,
      });
      console.error(`[GAGAL] ${doc.documentId}: ${reason}`);
    }
  }

  let embeddingStatus: IndexEmbeddingStatus = "not_generated_missing_api_key";
  if (apiKey) {
    const embeddedCount = allChunks.filter((c) => c.embedding.length > 0).length;
    embeddingStatus =
      embeddedCount === allChunks.length && allChunks.length > 0
        ? "ready"
        : "partial";
  }

  const index: KnowledgeIndex = {
    schemaVersion: manifest.schemaVersion,
    generatedAt: now,
    embeddingModel: EMBEDDING_MODEL,
    embeddingDimensions: EMBEDDING_DIMENSIONS,
    embeddingStatus,
    chunkTargetTokens: DEFAULT_TARGET_TOKENS,
    chunkOverlapTokens: DEFAULT_OVERLAP_TOKENS,
    totalDocuments: documentsSummary.length,
    publishedDocuments: documentsSummary.filter((d) => d.status === "Published")
      .length,
    inactiveDocuments: documentsSummary.filter((d) => d.status !== "Published")
      .length,
    totalChunks: allChunks.length,
    failedDocuments,
    documents: documentsSummary,
    chunks: allChunks,
  };

  const outPath = path.join(projectRoot, "src", "generated", "kb-index.json");
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(index, null, 2), "utf8");

  console.info(`\nKnowledge Base index selesai ditulis: ${outPath}`);
  console.info(
    `Ringkasan: ${index.publishedDocuments} dokumen Published, ${index.inactiveDocuments} dokumen non-aktif, ${index.totalChunks} chunks, status embedding: ${index.embeddingStatus}`
  );

  if (failedDocuments.length > 0) {
    console.error(`Gagal memproses ${failedDocuments.length} dokumen.`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Fatal error saat membangun Knowledge Base:", err);
  process.exit(1);
});

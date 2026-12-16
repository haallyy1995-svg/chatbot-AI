import fs from "fs/promises";
import path from "path";
import type { KnowledgeIndex } from "@/types/knowledge";
import { loadAndValidateManifest } from "./manifest-schema";

async function main() {
  const projectRoot = process.cwd();
  const manifest = await loadAndValidateManifest(projectRoot);
  console.info(
    `[OK] Manifest valid: ${manifest.documents.length} dokumen terdaftar.`
  );

  const missingFiles: string[] = [];
  for (const doc of manifest.documents) {
    const absPath = path.resolve(projectRoot, doc.filePath);
    try {
      const stat = await fs.stat(absPath);
      if (!stat.isFile()) {
        missingFiles.push(`${doc.documentId} (${doc.filePath} bukan file)`);
      }
    } catch {
      missingFiles.push(`${doc.documentId} (${doc.filePath} tidak ditemukan)`);
    }
  }

  if (missingFiles.length > 0) {
    console.error("[GAGAL] File sumber tidak ditemukan:");
    for (const item of missingFiles) console.error(`  - ${item}`);
    process.exit(1);
  }
  console.info("[OK] Seluruh file sumber yang terdaftar pada manifest tersedia.");

  const indexPath = path.join(projectRoot, "src", "generated", "kb-index.json");
  try {
    const rawIndex = await fs.readFile(indexPath, "utf8");
    const index = JSON.parse(rawIndex) as KnowledgeIndex;

    const nonPublishedChunks = index.chunks.filter(
      (c) => c.status !== "Published"
    );
    if (nonPublishedChunks.length > 0) {
      throw new Error(
        `Ditemukan ${nonPublishedChunks.length} chunk dari dokumen non-Published di dalam kb-index.json.`
      );
    }

    if (index.embeddingStatus === "ready") {
      const invalidDims = index.chunks.filter(
        (c) => c.embedding.length !== index.embeddingDimensions
      );
      if (invalidDims.length > 0) {
        throw new Error(
          `Ditemukan ${invalidDims.length} chunk dengan dimensi embedding tidak sesuai (${index.embeddingDimensions}).`
        );
      }
    }

    console.info(
      `[OK] Indeks kb-index.json valid (${index.totalChunks} chunks, status embedding: ${index.embeddingStatus}).`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("ENOENT")) {
      console.warn(
        "[INFO] src/generated/kb-index.json belum dibuat. Jalankan 'npm run kb:build' untuk membuatnya."
      );
    } else {
      console.error(`[GAGAL] Validasi kb-index.json: ${msg}`);
      process.exit(1);
    }
  }
}

main().catch((err) => {
  console.error("Fatal error saat validasi Knowledge Base:", err);
  process.exit(1);
});

import fs from "fs/promises";
import path from "path";
import { extractDocumentFromManifest } from "@/lib/kb/document-parser";
import type { ExtractedDocument, FailedDocumentReport } from "@/types/knowledge";
import { loadAndValidateManifest } from "./manifest-schema";

async function main() {
  const projectRoot = process.cwd();
  const manifest = await loadAndValidateManifest(projectRoot);

  const extracted: ExtractedDocument[] = [];
  const failed: FailedDocumentReport[] = [];

  for (const doc of manifest.documents) {
    if (doc.status !== "Published") {
      console.info(
        `[SKIP] ${doc.documentId} (${doc.status}) tidak diekstrak karena tidak berstatus Published.`
      );
      continue;
    }

    try {
      const result = await extractDocumentFromManifest(doc, projectRoot);
      extracted.push(result);
      console.info(
        `[OK] ${doc.documentId} -> ${result.sections.length} bagian, ${result.rawTextLength} karakter` +
          (result.ocrUsed ? ` (OCR: ${result.ocrNote})` : "")
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      failed.push({
        documentId: doc.documentId,
        documentName: doc.documentName,
        filePath: doc.filePath,
        reason,
      });
      console.error(`[GAGAL] ${doc.documentId}: ${reason}`);
    }
  }

  const outPath = path.join(
    projectRoot,
    "src",
    "generated",
    "extracted-documents.json"
  );
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(
    outPath,
    JSON.stringify(
      {
        extractedAt: new Date().toISOString(),
        totalExtracted: extracted.length,
        failedDocuments: failed,
        documents: extracted,
      },
      null,
      2
    ),
    "utf8"
  );

  console.info(`\nHasil ekstraksi disimpan ke: ${outPath}`);
  if (failed.length > 0) {
    console.warn(`Terdapat ${failed.length} dokumen gagal diekstrak.`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Fatal error saat ekstraksi dokumen:", err);
  process.exit(1);
});

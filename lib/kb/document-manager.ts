import crypto from "crypto";
import { constants as fsConstants } from "fs";
import fs from "fs/promises";
import path from "path";
import { generateEmbedding } from "@/lib/ai/embedding-service";
import {
  DEFAULT_OVERLAP_TOKENS,
  DEFAULT_TARGET_TOKENS,
  chunkExtractedDocument,
} from "@/lib/kb/chunker";
import { extractDocumentFromManifest } from "@/lib/kb/document-parser";
import {
  getRuntimeOverlayRoot,
  invalidateKnowledgeIndexCache,
} from "@/lib/kb/knowledge-engine";
import { logError, logInfo } from "@/lib/security/logger";
import { MAX_UPLOAD_FILE_SIZE_BYTES } from "@/lib/security/validation";
import type {
  AccessMode,
  DocumentStatus,
  KnowledgeChunk,
  KnowledgeDocumentSummary,
  KnowledgeIndex,
  KnowledgeManifest,
  ManifestDocument,
  SupportedFormat,
} from "@/types/knowledge";

export class DocumentValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "DocumentValidationError";
    this.statusCode = statusCode;
  }
}

export class DuplicateDocumentError extends DocumentValidationError {
  constructor(message: string) {
    super(message, 409);
    this.name = "DuplicateDocumentError";
  }
}

export class DocumentNotFoundError extends DocumentValidationError {
  constructor(message: string) {
    super(message, 404);
    this.name = "DocumentNotFoundError";
  }
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: "upload_document" | "upload_document_failed" | "reprocess_document" | "delete_document";
  actor: string;
  documentId: string;
  documentName: string;
  status: "success" | "failed";
  details?: string;
}

export interface UploadDocumentInput {
  fileName: string;
  buffer: Buffer;
  documentName: string;
  category: string;
  description?: string;
  accessMode: AccessMode;
  documentNumber?: string;
  version: string;
  effectiveDate?: string;
  status: DocumentStatus;
  unitKerja: string;
  requiresOcr?: boolean;
  uploadedBy: string;
}

export interface DocumentManagerOptions {
  projectRoot?: string;
  embedFn?: (text: string) => Promise<number[]>;
}

const EXTENSION_TO_FORMAT: Record<string, SupportedFormat> = {
  ".pdf": "pdf",
  ".docx": "docx",
  ".xlsx": "xlsx",
  ".txt": "txt",
  ".md": "markdown",
  ".markdown": "markdown",
};

const FORMAT_TO_MIME: Record<SupportedFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain; charset=utf-8",
  markdown: "text/markdown; charset=utf-8",
};

export function detectSupportedFormat(fileName: string): SupportedFormat | null {
  const ext = path.extname(fileName).toLowerCase();
  return EXTENSION_TO_FORMAT[ext] ?? null;
}

export function validateFileBuffer(fileName: string, buffer: Buffer): SupportedFormat {
  const format = detectSupportedFormat(fileName);
  if (!format) {
    throw new DocumentValidationError(
      "Format file tidak didukung. Gunakan PDF, DOCX, XLSX, TXT, atau Markdown (.md)."
    );
  }
  if (!buffer || buffer.length === 0) {
    throw new DocumentValidationError("File kosong (0 byte) atau tidak dapat dibaca.");
  }
  if (buffer.length > MAX_UPLOAD_FILE_SIZE_BYTES) {
    throw new DocumentValidationError(
      `Ukuran file melebihi batas maksimal ${Math.round(MAX_UPLOAD_FILE_SIZE_BYTES / (1024 * 1024))} MB.`
    );
  }

  // Validasi header dasar agar file rusak/palsu cepat tertolak
  if (format === "pdf") {
    const head = buffer.subarray(0, 1024).toString("latin1");
    if (!head.includes("%PDF-")) {
      throw new DocumentValidationError("File PDF tidak valid atau rusak (header %PDF tidak ditemukan).");
    }
  } else if (format === "docx" || format === "xlsx") {
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new DocumentValidationError(
        `File ${format.toUpperCase()} tidak valid atau rusak.`
      );
    }
  } else if (format === "txt" || format === "markdown") {
    if (buffer.includes(0x00)) {
      throw new DocumentValidationError("File teks mengandung karakter biner tidak valid.");
    }
  }

  return format;
}

function sanitizeFileBaseName(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  const base = path.basename(fileName, ext)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "dokumen";
  return `${base}${ext}`;
}

function resolveSafeKbPath(projectRoot: string, relativeFilePath: string): string {
  const kbRoot = path.resolve(projectRoot, "knowledge-base");
  const resolved = path.resolve(projectRoot, relativeFilePath);
  if (!resolved.startsWith(kbRoot + path.sep) && resolved !== kbRoot) {
    throw new DocumentValidationError("Lokasi penyimpanan file tidak diizinkan.", 400);
  }
  return resolved;
}

async function resolveStorageRoot(explicitRoot?: string): Promise<string> {
  if (explicitRoot) return explicitRoot;
  const cwd = process.cwd();
  try {
    await fs.access(path.join(cwd, "src", "generated"), fsConstants.W_OK);
    await fs.access(path.join(cwd, "knowledge-base"), fsConstants.W_OK);
    return cwd;
  } catch {
    // Fallback ke direktori sementara (/tmp/hallo-sobatku-kb) pada runtime read-only (mis. Vercel)
    const overlayRoot = getRuntimeOverlayRoot();
    const overlayManifest = path.join(overlayRoot, "knowledge-base", "manifest.json");
    const overlayIndex = path.join(overlayRoot, "src", "generated", "kb-index.json");

    try {
      await fs.access(overlayManifest);
    } catch {
      await fs.mkdir(path.dirname(overlayManifest), { recursive: true });
      const baseManifest = await fs.readFile(
        path.join(cwd, "knowledge-base", "manifest.json"),
        "utf8"
      ).catch(() => JSON.stringify({ schemaVersion: "1.0.0", updatedAt: new Date().toISOString(), documents: [] }));
      await fs.writeFile(overlayManifest, baseManifest, "utf8");
    }

    try {
      await fs.access(overlayIndex);
    } catch {
      await fs.mkdir(path.dirname(overlayIndex), { recursive: true });
      const baseIndex = await fs.readFile(
        path.join(cwd, "src", "generated", "kb-index.json"),
        "utf8"
      );
      await fs.writeFile(overlayIndex, baseIndex, "utf8");
    }

    return overlayRoot;
  }
}

async function writeJsonAtomic(targetPath: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.tmp.${process.pid}.${Date.now()}`;
  await fs.writeFile(tempPath, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tempPath, targetPath);
}

async function readManifest(projectRoot: string): Promise<KnowledgeManifest> {
  const manifestPath = path.join(projectRoot, "knowledge-base", "manifest.json");
  try {
    const raw = await fs.readFile(manifestPath, "utf8");
    return JSON.parse(raw) as KnowledgeManifest;
  } catch {
    return {
      schemaVersion: "1.0.0",
      updatedAt: new Date().toISOString(),
      documents: [],
    };
  }
}

async function readKnowledgeIndex(projectRoot: string): Promise<KnowledgeIndex> {
  const indexPath = path.join(projectRoot, "src", "generated", "kb-index.json");
  try {
    const raw = await fs.readFile(indexPath, "utf8");
    return JSON.parse(raw) as KnowledgeIndex;
  } catch {
    return {
      schemaVersion: "1.0.0",
      generatedAt: new Date().toISOString(),
      embeddingModel: "gemini-embedding-001",
      embeddingDimensions: 768,
      embeddingStatus: "ready",
      chunkTargetTokens: DEFAULT_TARGET_TOKENS,
      chunkOverlapTokens: DEFAULT_OVERLAP_TOKENS,
      totalDocuments: 0,
      publishedDocuments: 0,
      inactiveDocuments: 0,
      totalChunks: 0,
      failedDocuments: [],
      documents: [],
      chunks: [],
    };
  }
}

function recomputeIndexStats(index: KnowledgeIndex): KnowledgeIndex {
  const now = new Date().toISOString();
  const publishedDocuments = index.documents.filter((d) => d.status === "Published").length;
  const inactiveDocuments = index.documents.length - publishedDocuments;
  const embeddedCount = index.chunks.filter((c) => c.embedding && c.embedding.length > 0).length;

  let embeddingStatus = index.embeddingStatus;
  if (index.chunks.length === 0) {
    embeddingStatus = "ready";
  } else if (embeddedCount === index.chunks.length) {
    embeddingStatus = "ready";
  } else if (embeddedCount > 0) {
    embeddingStatus = "partial";
  } else {
    embeddingStatus = "not_generated_missing_api_key";
  }

  return {
    ...index,
    generatedAt: now,
    totalDocuments: index.documents.length,
    publishedDocuments,
    inactiveDocuments,
    totalChunks: index.chunks.length,
    embeddingStatus,
  };
}

async function appendAuditLog(projectRoot: string, entry: Omit<AuditLogEntry, "id" | "timestamp">): Promise<void> {
  const logPath = path.join(projectRoot, "knowledge-base", "audit-log.json");
  let logs: AuditLogEntry[] = [];
  try {
    const raw = await fs.readFile(logPath, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) logs = parsed;
  } catch {
    logs = [];
  }

  logs.unshift({
    id: `AUD-${Date.now().toString(36).toUpperCase()}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });

  // Simpan maksimal 500 riwayat terbaru agar file tetap ringan
  if (logs.length > 500) {
    logs = logs.slice(0, 500);
  }

  try {
    await writeJsonAtomic(logPath, logs);
  } catch (err) {
    logError("audit_log_write_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function indexSingleDocument(
  doc: ManifestDocument,
  index: KnowledgeIndex,
  projectRoot: string,
  embedFn: (text: string) => Promise<number[]>
): Promise<{ summary: KnowledgeDocumentSummary; chunks: KnowledgeChunk[] }> {
  const now = new Date().toISOString();

  if (doc.status !== "Published") {
    return {
      summary: {
        ...doc,
        chunkCount: 0,
        updatedAt: now,
        processingStatus: "skipped_inactive",
        kbSynced: false,
        ocrUsed: false,
      },
      chunks: [],
    };
  }

  let extractionRoot = projectRoot;
  try {
    await fs.access(resolveSafeKbPath(projectRoot, doc.filePath));
  } catch {
    extractionRoot = process.cwd();
  }
  const extracted = await extractDocumentFromManifest(doc, extractionRoot);
  const rawChunks = chunkExtractedDocument(extracted, {
    targetTokens: index.chunkTargetTokens || DEFAULT_TARGET_TOKENS,
    overlapTokens: index.chunkOverlapTokens || DEFAULT_OVERLAP_TOKENS,
  });

  const chunks: KnowledgeChunk[] = [];
  for (const chunk of rawChunks) {
    const embedding = await embedFn(chunk.content);
    chunks.push({
      ...chunk,
      embedding,
    });
  }

  return {
    summary: {
      ...doc,
      chunkCount: chunks.length,
      updatedAt: now,
      processingStatus: "indexed",
      kbSynced: true,
      ocrUsed: extracted.ocrUsed,
      ocrNote: extracted.ocrNote,
    },
    chunks,
  };
}

export async function addAndIndexDocument(
  input: UploadDocumentInput,
  options?: DocumentManagerOptions
): Promise<{ document: KnowledgeDocumentSummary; indexed: boolean; errorMessage?: string }> {
  const projectRoot = await resolveStorageRoot(options?.projectRoot);
  const embedFn = options?.embedFn ?? ((text: string) => generateEmbedding(text));

  const format = validateFileBuffer(input.fileName, input.buffer);
  const fileHash = crypto.createHash("sha256").update(input.buffer).digest("hex");

  const manifestPath = path.join(projectRoot, "knowledge-base", "manifest.json");
  const indexPath = path.join(projectRoot, "src", "generated", "kb-index.json");
  const manifest = await readManifest(projectRoot);
  const currentIndex = await readKnowledgeIndex(projectRoot);

  // Cek duplikasi fileHash atau nama dokumen yang sama
  const duplicateByHash = manifest.documents.find((d) => d.fileHash && d.fileHash === fileHash);
  if (duplicateByHash) {
    throw new DuplicateDocumentError(
      `File yang sama sudah pernah diunggah sebagai "${duplicateByHash.documentName}" (${duplicateByHash.documentId}).`
    );
  }
  const normalizedName = input.documentName.trim().toLowerCase();
  const duplicateByName = manifest.documents.find(
    (d) => d.documentName.trim().toLowerCase() === normalizedName
  );
  if (duplicateByName) {
    throw new DuplicateDocumentError(
      `Dokumen dengan nama "${duplicateByName.documentName}" sudah terdaftar (${duplicateByName.documentId}).`
    );
  }

  const now = new Date().toISOString();
  const categorySlug = input.category.trim().toLowerCase();
  const modeFolder = input.accessMode === "PUBLIC" ? "public" : "internal";
  const prefix = input.accessMode === "PUBLIC" ? "PUB" : "INT";
  const catCode = categorySlug.replace(/[^a-z0-9]/g, "").toUpperCase().slice(0, 4) || "DOC";
  const documentId = `${prefix}-${catCode}-${Date.now().toString(36).toUpperCase()}`;

  const safeBaseName = sanitizeFileBaseName(input.fileName);
  const uniqueFileName = `${documentId.toLowerCase()}-${safeBaseName}`;
  const relativeFilePath = `knowledge-base/${modeFolder}/${categorySlug}/${uniqueFileName}`;
  const absoluteFilePath = resolveSafeKbPath(projectRoot, relativeFilePath);

  const newManifestDoc: ManifestDocument = {
    documentId,
    documentName: input.documentName.trim(),
    category: categorySlug,
    description: input.description?.trim() || undefined,
    accessMode: input.accessMode,
    documentNumber: input.documentNumber?.trim() || `DOC/${documentId}`,
    version: input.version.trim() || "1.0",
    effectiveDate: input.effectiveDate || now.slice(0, 10),
    status: input.status,
    unitKerja: input.unitKerja.trim() || "Administrator",
    filePath: relativeFilePath,
    format,
    requiresOcr: Boolean(input.requiresOcr),
    fileSize: input.buffer.length,
    fileHash,
    uploadedAt: now,
    uploadedBy: input.uploadedBy,
  };

  // Simpan file fisik terlebih dahulu
  await fs.mkdir(path.dirname(absoluteFilePath), { recursive: true });
  await fs.writeFile(absoluteFilePath, input.buffer);

  const updatedManifest: KnowledgeManifest = {
    ...manifest,
    updatedAt: now,
    documents: [...manifest.documents, newManifestDoc],
  };

  try {
    await writeJsonAtomic(manifestPath, updatedManifest);
  } catch (err) {
    // Rollback file fisik jika manifest gagal ditulis
    await fs.rm(absoluteFilePath, { force: true }).catch(() => {});
    throw err;
  }

  let nextIndex: KnowledgeIndex = {
    ...currentIndex,
    documents: currentIndex.documents.filter((d) => d.documentId !== documentId),
    chunks: currentIndex.chunks.filter((c) => c.documentId !== documentId),
    failedDocuments: currentIndex.failedDocuments.filter((f) => f.documentId !== documentId),
  };

  try {
    const { summary, chunks } = await indexSingleDocument(
      newManifestDoc,
      nextIndex,
      projectRoot,
      embedFn
    );
    nextIndex.documents.push(summary);
    nextIndex.chunks.push(...chunks);
    nextIndex = recomputeIndexStats(nextIndex);

    await writeJsonAtomic(indexPath, nextIndex);
    invalidateKnowledgeIndexCache();

    await appendAuditLog(projectRoot, {
      action: "upload_document",
      actor: input.uploadedBy,
      documentId,
      documentName: newManifestDoc.documentName,
      status: "success",
      details: `Format ${format.toUpperCase()}, ${chunks.length} chunk terindeks.`,
    });

    logInfo("document_uploaded_and_indexed", {
      documentId,
      uploadedBy: input.uploadedBy,
      chunks: chunks.length,
    });

    return {
      document: summary,
      indexed: summary.processingStatus === "indexed",
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const failedSummary: KnowledgeDocumentSummary = {
      ...newManifestDoc,
      chunkCount: 0,
      updatedAt: new Date().toISOString(),
      processingStatus: "failed",
      kbSynced: false,
      errorMessage: reason,
      ocrUsed: false,
    };

    nextIndex.documents.push(failedSummary);
    nextIndex.failedDocuments.push({
      documentId,
      documentName: newManifestDoc.documentName,
      filePath: relativeFilePath,
      reason,
    });
    nextIndex = recomputeIndexStats(nextIndex);

    await writeJsonAtomic(indexPath, nextIndex);
    invalidateKnowledgeIndexCache();

    await appendAuditLog(projectRoot, {
      action: "upload_document_failed",
      actor: input.uploadedBy,
      documentId,
      documentName: newManifestDoc.documentName,
      status: "failed",
      details: reason,
    });

    logError("document_indexing_failed", { documentId, reason });

    return {
      document: failedSummary,
      indexed: false,
      errorMessage: reason,
    };
  }
}

export async function reprocessDocumentById(
  documentId: string,
  actor: string,
  options?: DocumentManagerOptions
): Promise<{ document: KnowledgeDocumentSummary; indexed: boolean; errorMessage?: string }> {
  const projectRoot = await resolveStorageRoot(options?.projectRoot);
  const embedFn = options?.embedFn ?? ((text: string) => generateEmbedding(text));

  const manifest = await readManifest(projectRoot);
  const manifestDoc = manifest.documents.find((d) => d.documentId === documentId);
  if (!manifestDoc) {
    throw new DocumentNotFoundError(`Dokumen dengan ID "${documentId}" tidak ditemukan.`);
  }

  const indexPath = path.join(projectRoot, "src", "generated", "kb-index.json");
  const currentIndex = await readKnowledgeIndex(projectRoot);

  let nextIndex: KnowledgeIndex = {
    ...currentIndex,
    documents: currentIndex.documents.filter((d) => d.documentId !== documentId),
    chunks: currentIndex.chunks.filter((c) => c.documentId !== documentId),
    failedDocuments: currentIndex.failedDocuments.filter((f) => f.documentId !== documentId),
  };

  try {
    const { summary, chunks } = await indexSingleDocument(
      manifestDoc,
      nextIndex,
      projectRoot,
      embedFn
    );
    nextIndex.documents.push(summary);
    nextIndex.chunks.push(...chunks);
    nextIndex = recomputeIndexStats(nextIndex);

    await writeJsonAtomic(indexPath, nextIndex);
    invalidateKnowledgeIndexCache();

    await appendAuditLog(projectRoot, {
      action: "reprocess_document",
      actor,
      documentId,
      documentName: manifestDoc.documentName,
      status: "success",
      details: `Proses ulang berhasil (${chunks.length} chunks).`,
    });

    return {
      document: summary,
      indexed: summary.processingStatus === "indexed",
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const failedSummary: KnowledgeDocumentSummary = {
      ...manifestDoc,
      chunkCount: 0,
      updatedAt: new Date().toISOString(),
      processingStatus: "failed",
      kbSynced: false,
      errorMessage: reason,
      ocrUsed: false,
    };

    nextIndex.documents.push(failedSummary);
    nextIndex.failedDocuments.push({
      documentId,
      documentName: manifestDoc.documentName,
      filePath: manifestDoc.filePath,
      reason,
    });
    nextIndex = recomputeIndexStats(nextIndex);

    await writeJsonAtomic(indexPath, nextIndex);
    invalidateKnowledgeIndexCache();

    await appendAuditLog(projectRoot, {
      action: "reprocess_document",
      actor,
      documentId,
      documentName: manifestDoc.documentName,
      status: "failed",
      details: reason,
    });

    return {
      document: failedSummary,
      indexed: false,
      errorMessage: reason,
    };
  }
}

export async function deleteDocumentById(
  documentId: string,
  actor: string,
  options?: DocumentManagerOptions
): Promise<{
  deletedDocumentId: string;
  deletedDocumentName: string;
  removedChunks: number;
  fileDeleted: boolean;
}> {
  const projectRoot = await resolveStorageRoot(options?.projectRoot);
  const manifestPath = path.join(projectRoot, "knowledge-base", "manifest.json");
  const indexPath = path.join(projectRoot, "src", "generated", "kb-index.json");

  const manifestSnapshot = await readManifest(projectRoot);
  const indexSnapshot = await readKnowledgeIndex(projectRoot);

  const targetManifestDoc = manifestSnapshot.documents.find(
    (d) => d.documentId === documentId
  );
  const targetIndexDoc = indexSnapshot.documents.find(
    (d) => d.documentId === documentId
  );

  if (!targetManifestDoc && !targetIndexDoc) {
    throw new DocumentNotFoundError(`Dokumen dengan ID "${documentId}" tidak ditemukan.`);
  }

  const targetName =
    targetManifestDoc?.documentName ?? targetIndexDoc?.documentName ?? documentId;
  const targetFilePath = targetManifestDoc?.filePath ?? targetIndexDoc?.filePath;

  const removedChunks = indexSnapshot.chunks.filter(
    (c) => c.documentId === documentId
  ).length;

  const nextManifest: KnowledgeManifest = {
    ...manifestSnapshot,
    updatedAt: new Date().toISOString(),
    documents: manifestSnapshot.documents.filter((d) => d.documentId !== documentId),
  };

  const nextIndex = recomputeIndexStats({
    ...indexSnapshot,
    documents: indexSnapshot.documents.filter((d) => d.documentId !== documentId),
    chunks: indexSnapshot.chunks.filter((c) => c.documentId !== documentId),
    failedDocuments: indexSnapshot.failedDocuments.filter(
      (f) => f.documentId !== documentId
    ),
  });

  // Tulis indeks dan manifest secara konsisten dengan rollback jika salah satu gagal
  await writeJsonAtomic(indexPath, nextIndex);
  try {
    await writeJsonAtomic(manifestPath, nextManifest);
  } catch (err) {
    // Rollback kb-index.json jika penulisan manifest gagal
    await writeJsonAtomic(indexPath, indexSnapshot).catch(() => {});
    throw err;
  }

  invalidateKnowledgeIndexCache();

  // Hapus file fisik jika tidak direferensikan dokumen lain
  let fileDeleted = false;
  if (targetFilePath) {
    const stillReferenced = nextManifest.documents.some(
      (d) => d.filePath === targetFilePath
    );
    if (!stillReferenced) {
      try {
        const absPath = resolveSafeKbPath(projectRoot, targetFilePath);
        await fs.rm(absPath, { force: true });
        fileDeleted = true;
      } catch (err) {
        logError("document_file_delete_warning", {
          documentId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  await appendAuditLog(projectRoot, {
    action: "delete_document",
    actor,
    documentId,
    documentName: targetName,
    status: "success",
    details: `${removedChunks} chunk dihapus dari knowledge base. File fisik dihapus: ${fileDeleted}.`,
  });

  logInfo("document_deleted", {
    documentId,
    actor,
    removedChunks,
    fileDeleted,
  });

  return {
    deletedDocumentId: documentId,
    deletedDocumentName: targetName,
    removedChunks,
    fileDeleted,
  };
}

export async function getDocumentFileForDownload(
  documentId: string,
  explicitRoot?: string
): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
  const projectRoot = await resolveStorageRoot(explicitRoot);
  const manifest = await readManifest(projectRoot);
  const index = await readKnowledgeIndex(projectRoot);

  const doc =
    manifest.documents.find((d) => d.documentId === documentId) ??
    index.documents.find((d) => d.documentId === documentId);

  if (!doc) {
    throw new DocumentNotFoundError(`Dokumen dengan ID "${documentId}" tidak ditemukan.`);
  }

  const absPath = resolveSafeKbPath(projectRoot, doc.filePath);
  let buffer: Buffer;
  try {
    buffer = await fs.readFile(absPath);
  } catch {
    const fallbackPath = resolveSafeKbPath(process.cwd(), doc.filePath);
    buffer = await fs.readFile(fallbackPath);
  }
  const fileName = path.basename(absPath);
  const mimeType = FORMAT_TO_MIME[doc.format] ?? "application/octet-stream";

  return { buffer, fileName, mimeType };
}

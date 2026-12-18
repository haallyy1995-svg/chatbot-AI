import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { NextRequest } from "next/server";
import {
  GET as downloadDocumentGet,
} from "../app/api/kb/documents/[id]/download/route";
import {
  POST as reprocessDocumentPost,
} from "../app/api/kb/documents/[id]/reprocess/route";
import {
  DELETE as deleteDocumentRoute,
  GET as getDocumentDetailRoute,
} from "../app/api/kb/documents/[id]/route";
import {
  GET as listDocumentsRoute,
  POST as uploadDocumentRoute,
} from "../app/api/kb/documents/route";
import { processChatRequest } from "../lib/ai/chat-engine";
import {
  DocumentNotFoundError,
  DocumentValidationError,
  DuplicateDocumentError,
  addAndIndexDocument,
  deleteDocumentById,
  getDocumentFileForDownload,
  reprocessDocumentById,
} from "../lib/kb/document-manager";
import { retrieveRelevantChunks } from "../lib/kb/knowledge-engine";
import {
  SESSION_COOKIE_NAME,
  createSessionPayload,
  signSessionToken,
} from "../lib/security/auth";
import type { KnowledgeIndex } from "../types/knowledge";

function makeEmbeddingForText(text: string): number[] {
  const lower = text.toLowerCase();
  if (lower.includes("koperasi") || lower.includes("pendirian")) {
    return [0.95, 0.05, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01];
  }
  if (lower.includes("beasiswa") || lower.includes("umkm")) {
    return [0.01, 0.95, 0.05, 0.01, 0.01, 0.01, 0.01, 0.01];
  }
  return [0.01, 0.01, 0.95, 0.01, 0.01, 0.01, 0.01, 0.01];
}

async function createTempWorkspace(): Promise<string> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sobatku-docmgr-"));
  await fs.mkdir(path.join(tmpDir, "knowledge-base", "public", "pelayanan"), {
    recursive: true,
  });
  await fs.mkdir(path.join(tmpDir, "src", "generated"), { recursive: true });

  await fs.writeFile(
    path.join(tmpDir, "knowledge-base", "manifest.json"),
    JSON.stringify(
      {
        schemaVersion: "1.0.0",
        updatedAt: "2026-12-18T00:00:00Z",
        documents: [],
      },
      null,
      2
    ),
    "utf8"
  );

  const initialIndex: KnowledgeIndex = {
    schemaVersion: "1.0.0",
    generatedAt: "2026-12-18T00:00:00Z",
    embeddingModel: "gemini-embedding-001",
    embeddingDimensions: 8,
    embeddingStatus: "ready",
    chunkTargetTokens: 700,
    chunkOverlapTokens: 100,
    totalDocuments: 0,
    publishedDocuments: 0,
    inactiveDocuments: 0,
    totalChunks: 0,
    failedDocuments: [],
    documents: [],
    chunks: [],
  };

  await fs.writeFile(
    path.join(tmpDir, "src", "generated", "kb-index.json"),
    JSON.stringify(initialIndex, null, 2),
    "utf8"
  );

  return tmpDir;
}

function makeRequestWithRole(
  url: string,
  method: string,
  role: "public" | "asn" | "admin"
): NextRequest {
  const headers = new Headers();
  if (role !== "public") {
    process.env.SESSION_SECRET = "test-secret-for-doc-management-32bytes!!";
    const payload = createSessionPayload(role, role === "admin" ? "admin_test" : "ASN User");
    const token = signSessionToken(payload);
    headers.set("cookie", `${SESSION_COOKIE_NAME}=${token}`);
  }
  return new NextRequest(url, { method, headers });
}

test("RBAC API: USER (public & asn) ditolak mengakses seluruh endpoint manajemen dokumen", async () => {
  for (const role of ["public", "asn"] as const) {
    const expectedStatus = role === "public" ? 401 : 403;

    const listRes = await listDocumentsRoute(
      makeRequestWithRole("http://localhost/api/kb/documents", "GET", role)
    );
    assert.equal(listRes.status, expectedStatus);

    const uploadRes = await uploadDocumentRoute(
      makeRequestWithRole("http://localhost/api/kb/documents", "POST", role)
    );
    assert.equal(uploadRes.status, expectedStatus);

    const detailRes = await getDocumentDetailRoute(
      makeRequestWithRole("http://localhost/api/kb/documents/DOC-1", "GET", role),
      { params: Promise.resolve({ id: "DOC-1" }) }
    );
    assert.equal(detailRes.status, expectedStatus);

    const deleteRes = await deleteDocumentRoute(
      makeRequestWithRole("http://localhost/api/kb/documents/DOC-1", "DELETE", role),
      { params: Promise.resolve({ id: "DOC-1" }) }
    );
    assert.equal(deleteRes.status, expectedStatus);

    const dlRes = await downloadDocumentGet(
      makeRequestWithRole("http://localhost/api/kb/documents/DOC-1/download", "GET", role),
      { params: Promise.resolve({ id: "DOC-1" }) }
    );
    assert.equal(dlRes.status, expectedStatus);

    const reprocessRes = await reprocessDocumentPost(
      makeRequestWithRole("http://localhost/api/kb/documents/DOC-1/reprocess", "POST", role),
      { params: Promise.resolve({ id: "DOC-1" }) }
    );
    assert.equal(reprocessRes.status, expectedStatus);
  }
});

test("Lifecycle Tambah -> Chatbot RAG -> Hapus Dokumen menjaga konsistensi KB & isolasi dokumen lain", async () => {
  const tmpDir = await createTempWorkspace();
  try {
    const embedFn = async (text: string) => makeEmbeddingForText(text);

    // 1. Admin mengunggah 2 dokumen berbeda
    const doc1Res = await addAndIndexDocument(
      {
        fileName: "panduan-pendirian-koperasi.txt",
        buffer: Buffer.from(
          "Panduan resmi pendirian koperasi baru membutuhkan minimal 9 orang pendiri dan akta notaris.",
          "utf8"
        ),
        documentName: "Panduan Pendirian Koperasi 2026",
        category: "pelayanan",
        description: "Persyaratan pendirian koperasi.",
        accessMode: "PUBLIC",
        version: "1.0",
        status: "Published",
        unitKerja: "Bidang Kelembagaan",
        uploadedBy: "admin_utama",
      },
      { projectRoot: tmpDir, embedFn }
    );

    assert.equal(doc1Res.indexed, true);
    assert.equal(doc1Res.document.processingStatus, "indexed");
    assert.equal(doc1Res.document.kbSynced, true);
    assert.equal(doc1Res.document.uploadedBy, "admin_utama");
    assert.ok(doc1Res.document.chunkCount >= 1);

    const doc2Res = await addAndIndexDocument(
      {
        fileName: "program-beasiswa-umkm.txt",
        buffer: Buffer.from(
          "Program pelatihan dan beasiswa UMKM digital dibuka setiap triwulan untuk pelaku usaha mikro.",
          "utf8"
        ),
        documentName: "Program Beasiswa UMKM 2026",
        category: "pelayanan",
        description: "Informasi pelatihan UMKM.",
        accessMode: "PUBLIC",
        version: "1.0",
        status: "Published",
        unitKerja: "Bidang UMKM",
        uploadedBy: "admin_utama",
      },
      { projectRoot: tmpDir, embedFn }
    );
    assert.equal(doc2Res.indexed, true);

    // 2. Pastikan dokumen bisa diunduh
    const downloaded = await getDocumentFileForDownload(
      doc1Res.document.documentId,
      tmpDir
    );
    assert.ok(downloaded.buffer.toString("utf8").includes("9 orang pendiri"));

    // 3. Pastikan chatbot & retrieval menemukan dokumen baru
    const liveIndex = JSON.parse(
      await fs.readFile(path.join(tmpDir, "src", "generated", "kb-index.json"), "utf8")
    ) as KnowledgeIndex;

    const chatAnswer = await processChatRequest(
      {
        question: "Bagaimana syarat pendirian koperasi baru?",
        mode: "PUBLIC",
        role: "public",
        history: [],
      },
      {
        customIndex: liveIndex,
        embedQuery: embedFn,
        generateAnswer: async ({ prompt }: { prompt: string }) => {
          assert.ok(prompt.includes("9 orang pendiri"));
          return "Pendirian koperasi membutuhkan minimal 9 orang pendiri.";
        },
      }
    );
    assert.ok(chatAnswer.sources.some((s) => s.documentId === doc1Res.document.documentId));

    // 4. Hapus dokumen 1 dan pastikan dokumen 2 tetap aman
    const delResult = await deleteDocumentById(
      doc1Res.document.documentId,
      "admin_utama",
      { projectRoot: tmpDir }
    );
    assert.equal(delResult.deletedDocumentId, doc1Res.document.documentId);
    assert.ok(delResult.removedChunks >= 1);
    assert.equal(delResult.fileDeleted, true);

    const indexAfterDelete = JSON.parse(
      await fs.readFile(path.join(tmpDir, "src", "generated", "kb-index.json"), "utf8")
    ) as KnowledgeIndex;

    assert.equal(indexAfterDelete.documents.length, 1);
    assert.equal(indexAfterDelete.documents[0].documentId, doc2Res.document.documentId);
    assert.equal(
      indexAfterDelete.chunks.some((c) => c.documentId === doc1Res.document.documentId),
      false
    );

    // 5. Pastikan retrieval tidak lagi mengembalikan dokumen yang dihapus
    const chunksAfterDelete = retrieveRelevantChunks({
      queryEmbedding: makeEmbeddingForText("syarat pendirian koperasi"),
      mode: "PUBLIC",
      role: "public",
      minScore: 0.5,
      customIndex: indexAfterDelete,
    });
    assert.equal(
      chunksAfterDelete.some((c) => c.documentId === doc1Res.document.documentId),
      false
    );

    // 6. Pastikan audit log tercatat
    const auditLogs = JSON.parse(
      await fs.readFile(path.join(tmpDir, "knowledge-base", "audit-log.json"), "utf8")
    ) as Array<{ action: string; documentId: string }>;
    assert.ok(
      auditLogs.some(
        (l) => l.action === "delete_document" && l.documentId === doc1Res.document.documentId
      )
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("Validasi duplikat, format tidak valid, kegagalan indeks, dan proses ulang", async () => {
  const tmpDir = await createTempWorkspace();
  try {
    const embedFn = async (text: string) => makeEmbeddingForText(text);

    // Format tidak didukung (.exe)
    await assert.rejects(
      () =>
        addAndIndexDocument(
          {
            fileName: "malware.exe",
            buffer: Buffer.from("MZ"),
            documentName: "File Tidak Valid",
            category: "pelayanan",
            accessMode: "PUBLIC",
            version: "1.0",
            status: "Published",
            unitKerja: "Admin",
            uploadedBy: "admin",
          },
          { projectRoot: tmpDir, embedFn }
        ),
      DocumentValidationError
    );

    // Unggah dokumen yang embedding-nya gagal -> status 'failed', tidak masuk ke chunk aktif
    const failedRes = await addAndIndexDocument(
      {
        fileName: "dokumen-uji.txt",
        buffer: Buffer.from("Konten uji coba pemrosesan ulang koperasi.", "utf8"),
        documentName: "Dokumen Uji Pemrosesan",
        category: "pelayanan",
        accessMode: "PUBLIC",
        version: "1.0",
        status: "Published",
        unitKerja: "Admin",
        uploadedBy: "admin",
      },
      {
        projectRoot: tmpDir,
        embedFn: async () => {
          throw new Error("Simulated Gemini API Error");
        },
      }
    );
    assert.equal(failedRes.indexed, false);
    assert.equal(failedRes.document.processingStatus, "failed");
    assert.equal(failedRes.document.kbSynced, false);
    assert.equal(failedRes.document.chunkCount, 0);

    // Cegah duplikat file yang sama
    await assert.rejects(
      () =>
        addAndIndexDocument(
          {
            fileName: "dokumen-uji-copy.txt",
            buffer: Buffer.from("Konten uji coba pemrosesan ulang koperasi.", "utf8"),
            documentName: "Dokumen Uji Lain",
            category: "pelayanan",
            accessMode: "PUBLIC",
            version: "1.0",
            status: "Published",
            unitKerja: "Admin",
            uploadedBy: "admin",
          },
          { projectRoot: tmpDir, embedFn }
        ),
      DuplicateDocumentError
    );

    // Proses ulang dengan embedFn sehat -> berhasil diproses
    const reprocessed = await reprocessDocumentById(
      failedRes.document.documentId,
      "admin",
      { projectRoot: tmpDir, embedFn }
    );
    assert.equal(reprocessed.indexed, true);
    assert.equal(reprocessed.document.processingStatus, "indexed");
    assert.equal(reprocessed.document.kbSynced, true);
    assert.ok(reprocessed.document.chunkCount >= 1);

    // Hapus ID yang tidak ada -> DocumentNotFoundError
    await assert.rejects(
      () => deleteDocumentById("ID-TIDAK-ADA", "admin", { projectRoot: tmpDir }),
      DocumentNotFoundError
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

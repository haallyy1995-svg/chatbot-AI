import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import type { KnowledgeManifest } from "@/types/knowledge";

export const ManifestDocumentSchema = z.object({
  documentId: z
    .string()
    .trim()
    .min(1)
    .regex(/^[A-Za-z0-9_-]+$/, "documentId hanya boleh huruf, angka, _ atau -"),
  documentName: z.string().trim().min(3),
  category: z.string().trim().min(2),
  description: z.string().trim().max(1000).optional(),
  accessMode: z.enum(["PUBLIC", "INTERNAL"]),
  documentNumber: z.string().trim().min(1),
  version: z.string().trim().min(1),
  effectiveDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "effectiveDate harus berformat YYYY-MM-DD"),
  status: z.enum(["Published", "Draft", "Archived"]),
  unitKerja: z.string().trim().min(2),
  filePath: z.string().trim().min(1),
  format: z.enum(["pdf", "docx", "xlsx", "txt", "markdown"]),
  requiresOcr: z.boolean().optional(),
  fileSize: z.number().int().nonnegative().optional(),
  fileHash: z.string().trim().optional(),
  uploadedAt: z.string().trim().optional(),
  uploadedBy: z.string().trim().optional(),
});

export const KnowledgeManifestSchema = z.object({
  schemaVersion: z.string().trim().min(1),
  updatedAt: z.string().trim().min(1),
  documents: z.array(ManifestDocumentSchema),
});

export async function loadAndValidateManifest(
  projectRoot: string
): Promise<KnowledgeManifest> {
  const manifestPath = path.join(projectRoot, "knowledge-base", "manifest.json");
  const raw = await fs.readFile(manifestPath, "utf8");
  const parsedJson: unknown = JSON.parse(raw);
  const manifest = KnowledgeManifestSchema.parse(parsedJson);

  const seenIds = new Set<string>();
  for (const doc of manifest.documents) {
    if (seenIds.has(doc.documentId)) {
      throw new Error(`Duplikat documentId pada manifest: ${doc.documentId}`);
    }
    seenIds.add(doc.documentId);

    const normalized = doc.filePath.replace(/\\/g, "/");
    if (normalized.includes("..")) {
      throw new Error(`Path tidak aman pada manifest: ${doc.filePath}`);
    }
    const expectedPrefix =
      doc.accessMode === "PUBLIC"
        ? "knowledge-base/public/"
        : "knowledge-base/internal/";
    if (!normalized.startsWith(expectedPrefix)) {
      throw new Error(
        `Dokumen ${doc.documentId} (${doc.accessMode}) harus berada di bawah '${expectedPrefix}', ditemukan '${doc.filePath}'`
      );
    }
  }

  return manifest;
}

export async function loadEnvLocalIfPresent(projectRoot: string): Promise<void> {
  for (const fileName of [".env.local", ".env"]) {
    const envPath = path.join(projectRoot, fileName);
    try {
      const content = await fs.readFile(envPath, "utf8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let value = trimmed.slice(eqIdx + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        if (key && !(key in process.env)) {
          process.env[key] = value;
        }
      }
    } catch {
      // File env opsional tidak ada
    }
  }
}

import { z } from "zod";

export const MAX_QUESTION_LENGTH = 1000;
export const MAX_HISTORY_TURNS = 10;
export const MAX_HISTORY_ITEM_LENGTH = 1500;

export const ChatHistoryItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z
    .string()
    .trim()
    .min(1, "Isi riwayat tidak boleh kosong")
    .max(
      MAX_HISTORY_ITEM_LENGTH,
      `Panjang setiap pesan riwayat maksimal ${MAX_HISTORY_ITEM_LENGTH} karakter`
    ),
});

export const ChatRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Pertanyaan minimal 3 karakter")
    .max(
      MAX_QUESTION_LENGTH,
      `Pertanyaan maksimal ${MAX_QUESTION_LENGTH} karakter`
    ),
  mode: z.enum(["PUBLIC", "INTERNAL"]),
  history: z
    .array(ChatHistoryItemSchema)
    .max(
      MAX_HISTORY_TURNS,
      `Riwayat percakapan dibatasi maksimal ${MAX_HISTORY_TURNS} pesan`
    )
    .optional()
    .default([]),
});

export const AuthLoginSchema = z.discriminatedUnion("loginType", [
  z.object({
    loginType: z.literal("admin"),
    username: z.string().trim().min(1, "Username wajib diisi").max(100),
    password: z.string().min(1, "Password wajib diisi").max(200),
  }),
  z.object({
    loginType: z.literal("asn"),
    accessCode: z.string().trim().min(1, "Kode akses ASN wajib diisi").max(200),
  }),
]);

export const DocumentIdParamSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/, "Format Document ID tidak valid");

export const MAX_UPLOAD_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export const UploadDocumentMetaSchema = z.object({
  documentName: z
    .string()
    .trim()
    .min(3, "Nama dokumen minimal 3 karakter")
    .max(200, "Nama dokumen maksimal 200 karakter"),
  category: z
    .string()
    .trim()
    .min(2, "Kategori dokumen wajib diisi")
    .max(60, "Kategori maksimal 60 karakter")
    .regex(/^[A-Za-z0-9_-]+$/, "Kategori hanya boleh huruf, angka, _ atau -"),
  description: z
    .string()
    .trim()
    .max(1000, "Deskripsi dokumen maksimal 1000 karakter")
    .optional()
    .default(""),
  accessMode: z.enum(["PUBLIC", "INTERNAL"]).default("PUBLIC"),
  documentNumber: z.string().trim().max(100).optional(),
  version: z.string().trim().min(1).max(30).default("1.0"),
  effectiveDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal efektif harus berformat YYYY-MM-DD")
    .optional(),
  status: z.enum(["Published", "Draft", "Archived"]).default("Published"),
  unitKerja: z.string().trim().min(2).max(120).default("Administrator"),
  requiresOcr: z.boolean().optional().default(false),
});

"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  UploadCloud,
  X,
} from "lucide-react";
import { MAX_UPLOAD_FILE_SIZE_BYTES } from "@/lib/security/validation";
import type { KnowledgeDocumentSummary } from "@/types/knowledge";

type SafeDoc = Omit<KnowledgeDocumentSummary, "filePath">;

interface UploadDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (result: {
    document: SafeDoc;
    indexed: boolean;
    errorMessage?: string;
  }) => void;
}

const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".xlsx", ".txt", ".md", ".markdown"];

const CATEGORIES = [
  { value: "pelayanan", label: "Pelayanan Publik" },
  { value: "regulasi", label: "Regulasi & Kebijakan" },
  { value: "faq", label: "FAQ" },
  { value: "sop", label: "SOP" },
  { value: "administrasi", label: "Administrasi" },
  { value: "template", label: "Template" },
  { value: "profil", label: "Profil Instansi" },
];

export function formatFileSize(bytes?: number): string {
  if (bytes === undefined || bytes === null) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : "";
}

export function UploadDocumentModal({
  isOpen,
  onClose,
  onSuccess,
}: UploadDocumentModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [documentName, setDocumentName] = useState("");
  const [category, setCategory] = useState("pelayanan");
  const [description, setDescription] = useState("");
  const [accessMode, setAccessMode] = useState<"PUBLIC" | "INTERNAL">("PUBLIC");
  const [status, setStatus] = useState<"Published" | "Draft">("Published");
  const [documentNumber, setDocumentNumber] = useState("");
  const [unitKerja, setUnitKerja] = useState("Administrator");

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [stage, setStage] = useState<
    "idle" | "waiting" | "processing" | "success" | "failed"
  >("idle");
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  function resetForm() {
    setFile(null);
    setDocumentName("");
    setCategory("pelayanan");
    setDescription("");
    setAccessMode("PUBLIC");
    setStatus("Published");
    setDocumentNumber("");
    setUnitKerja("Administrator");
    setSubmitting(false);
    setUploadProgress(0);
    setStage("idle");
    setError(null);
  }

  function handleClose() {
    if (submitting) return;
    resetForm();
    onClose();
  }

  function validateAndSelectFile(selected: File | null) {
    setError(null);
    if (!selected) return;

    const ext = getExtension(selected.name);
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(
        `Format file "${ext || "tidak dikenal"}" tidak didukung. Gunakan PDF, DOCX, XLSX, TXT, atau Markdown (.md).`
      );
      return;
    }
    if (selected.size === 0) {
      setError("File kosong (0 byte) dan tidak dapat dibaca.");
      return;
    }
    if (selected.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
      setError(
        `Ukuran file (${formatFileSize(selected.size)}) melebihi batas maksimal ${formatFileSize(MAX_UPLOAD_FILE_SIZE_BYTES)}.`
      );
      return;
    }

    setFile(selected);
    if (!documentName.trim()) {
      const base = selected.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      setDocumentName(base);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0] ?? null;
    validateAndSelectFile(dropped);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!file) {
      setError("Silakan pilih atau seret file dokumen terlebih dahulu.");
      return;
    }
    if (documentName.trim().length < 3) {
      setError("Nama dokumen wajib diisi minimal 3 karakter.");
      return;
    }

    setSubmitting(true);
    setStage("waiting");
    setUploadProgress(0);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("documentName", documentName.trim());
    formData.append("category", category);
    formData.append("description", description.trim());
    formData.append("accessMode", accessMode);
    formData.append("status", status);
    if (documentNumber.trim()) {
      formData.append("documentNumber", documentNumber.trim());
    }
    formData.append("unitKerja", unitKerja.trim() || "Administrator");

    try {
      const result = await new Promise<{
        ok: boolean;
        status: number;
        data: {
          error?: string;
          document?: SafeDoc;
          indexed?: boolean;
          errorMessage?: string;
        };
      }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/kb/documents");

        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            const pct = Math.round((evt.loaded / evt.total) * 100);
            setUploadProgress(pct);
            if (pct >= 100) {
              setStage("processing");
            }
          }
        };

        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText);
            resolve({
              ok: xhr.status >= 200 && xhr.status < 300,
              status: xhr.status,
              data: parsed,
            });
          } catch {
            reject(new Error("Respons server tidak valid."));
          }
        };

        xhr.onerror = () => reject(new Error("Koneksi ke server gagal."));
        xhr.send(formData);
      });

      if (!result.ok || !result.data.document) {
        setStage("failed");
        setError(result.data.error || "Gagal mengunggah dokumen.");
        setSubmitting(false);
        return;
      }

      if (result.data.document.processingStatus === "failed") {
        setStage("failed");
        setError(
          result.data.errorMessage ||
            "Dokumen tersimpan tetapi gagal diindeks ke knowledge base."
        );
        onSuccess({
          document: result.data.document,
          indexed: false,
          errorMessage: result.data.errorMessage,
        });
        setSubmitting(false);
        return;
      }

      setStage("success");
      onSuccess({
        document: result.data.document,
        indexed: Boolean(result.data.indexed),
      });
      setTimeout(() => {
        resetForm();
        onClose();
      }, 600);
    } catch (err) {
      setStage("failed");
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengunggah."
      );
      setSubmitting(false);
    }
  }

  const extLabel = file ? getExtension(file.name).replace(".", "").toUpperCase() : "-";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-sky-200 bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-sky-100 bg-white px-6 py-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Tambahkan Dokumen Knowledge Base
            </h2>
            <p className="text-xs text-slate-500">
              Dokumen yang diunggah akan diekstrak, di-chunk, di-embed, dan langsung tersedia untuk chatbot.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
            aria-label="Tutup modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {/* Drag & Drop Area */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
              dragActive
                ? "border-sky-500 bg-sky-50"
                : file
                  ? "border-emerald-300 bg-emerald-50/40"
                  : "border-sky-200 bg-sky-50/40 hover:border-sky-400"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.txt,.md,.markdown"
              onChange={(e) =>
                validateAndSelectFile(e.target.files?.[0] ?? null)
              }
              className="hidden"
            />

            {!file ? (
              <div className="space-y-2">
                <UploadCloud className="mx-auto h-10 w-10 text-sky-600" />
                <p className="text-sm font-bold text-slate-800">
                  Seret dan lepas dokumen ke area ini
                </p>
                <p className="text-xs text-slate-500">
                  Format didukung: PDF, DOCX, XLSX, TXT, MD (Maks. 15 MB)
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-2 inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-sky-700"
                >
                  Pilih File dari Perangkat
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-between gap-3 sm:flex-row sm:text-left">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-sky-100 p-2.5 text-sky-700">
                    <FileText className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {file.name}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="rounded-md bg-sky-100 px-2 py-0.5 font-bold text-sky-800">
                        Format: {extLabel}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                        Ukuran: {formatFileSize(file.size)}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs font-bold text-sky-700 hover:bg-sky-50 disabled:opacity-40"
                >
                  Ganti File
                </button>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Nama Dokumen <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={documentName}
                onChange={(e) => setDocumentName(e.target.value)}
                placeholder="Contoh: Standar Pelayanan Perizinan Koperasi 2026"
                className="w-full rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Kategori Dokumen
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Mode Akses
              </label>
              <select
                value={accessMode}
                onChange={(e) =>
                  setAccessMode(e.target.value as "PUBLIC" | "INTERNAL")
                }
                className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              >
                <option value="PUBLIC">PUBLIC (Umum &amp; ASN)</option>
                <option value="INTERNAL">INTERNAL (Khusus ASN &amp; Admin)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Nomor Dokumen (Opsional)
              </label>
              <input
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="Contoh: 500.3/SP-02/KUKM/2026"
                className="w-full rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Status Publikasi
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as "Published" | "Draft")
                }
                className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              >
                <option value="Published">Published (Aktif di Chatbot)</option>
                <option value="Draft">Draft (Belum diindeks ke Chatbot)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Deskripsi Dokumen
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ringkasan singkat isi atau tujuan dokumen..."
                className="w-full rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Status & Progress Indicator */}
          {stage !== "idle" && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span className="flex items-center gap-2">
                  {stage === "waiting" && (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                      Menunggu diproses (Mengunggah {uploadProgress}%)...
                    </>
                  )}
                  {stage === "processing" && (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                      Sedang diproses (Ekstraksi teks, chunking &amp; embedding)...
                    </>
                  )}
                  {stage === "success" && (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Berhasil diproses dan diindeks ke Knowledge Base!
                    </>
                  )}
                  {stage === "failed" && (
                    <>
                      <AlertCircle className="h-4 w-4 text-red-600" />
                      Gagal diproses
                    </>
                  )}
                </span>
                {(stage === "waiting" || stage === "processing") && (
                  <span>{uploadProgress}%</span>
                )}
              </div>
              {(stage === "waiting" || stage === "processing") && (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sky-200">
                  <div
                    className="h-full bg-sky-600 transition-all duration-300"
                    style={{ width: `${Math.max(10, uploadProgress)}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-sky-100 pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !file}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-sky-700 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memproses...
                </>
              ) : (
                "Simpan Dokumen"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

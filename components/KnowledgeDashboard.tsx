"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Filter,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { DeleteDocumentModal } from "@/components/DeleteDocumentModal";
import { Navbar } from "@/components/Navbar";
import {
  UploadDocumentModal,
  formatFileSize,
} from "@/components/UploadDocumentModal";
import type { UserRole } from "@/types/chat";
import type {
  KnowledgeDocumentSummary,
  ProcessingStatus,
} from "@/types/knowledge";

type DocumentRow = Omit<KnowledgeDocumentSummary, "filePath">;

const PAGE_SIZE = 10;

function getProcessingStatusBadge(status: ProcessingStatus) {
  switch (status) {
    case "indexed":
      return {
        label: "Berhasil diproses",
        className: "bg-emerald-100 text-emerald-800",
        icon: CheckCircle2,
      };
    case "processing":
      return {
        label: "Sedang diproses",
        className: "bg-sky-100 text-sky-800",
        icon: Loader2,
      };
    case "waiting":
      return {
        label: "Menunggu diproses",
        className: "bg-amber-100 text-amber-800",
        icon: Clock,
      };
    case "failed":
      return {
        label: "Gagal diproses",
        className: "bg-red-100 text-red-800",
        icon: AlertCircle,
      };
    case "skipped_inactive":
    default:
      return {
        label: "Non-Aktif (Draft/Archived)",
        className: "bg-slate-100 text-slate-700",
        icon: ShieldAlert,
      };
  }
}

export function KnowledgeDashboard() {
  const [role, setRole] = useState<UserRole>("public");
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  // Modals & action states
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DocumentRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [reprocessingId, setReprocessingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Filters, sort, pagination
  const [search, setSearch] = useState("");
  const [accessFilter, setAccessFilter] = useState<"ALL" | "PUBLIC" | "INTERNAL">("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [processingFilter, setProcessingFilter] = useState<"ALL" | ProcessingStatus>("ALL");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [currentPage, setCurrentPage] = useState(1);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/kb/documents");
      const data = await res.json();
      if (!res.ok) {
        setDocuments([]);
        setError(data.error || "Akses ditolak.");
        return;
      }
      setDocuments(data.documents || []);
    } catch {
      setError("Gagal memuat inventaris dokumen.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments, role]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    documents.forEach((d) => {
      if (d.category) set.add(d.category);
    });
    return Array.from(set).sort();
  }, [documents]);

  const filtered = useMemo(() => {
    const list = documents.filter((doc) => {
      if (accessFilter !== "ALL" && doc.accessMode !== accessFilter) return false;
      if (categoryFilter !== "ALL" && doc.category !== categoryFilter) return false;
      if (
        processingFilter !== "ALL" &&
        doc.processingStatus !== processingFilter
      ) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${doc.documentId} ${doc.documentName} ${doc.documentNumber} ${doc.category} ${doc.description || ""} ${doc.unitKerja} ${doc.uploadedBy || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const ta = new Date(a.uploadedAt || a.updatedAt).getTime();
      const tb = new Date(b.uploadedAt || b.updatedAt).getTime();
      return sortOrder === "newest" ? tb - ta : ta - tb;
    });

    return list;
  }, [documents, accessFilter, categoryFilter, processingFilter, search, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedDocs = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [search, accessFilter, categoryFilter, processingFilter, sortOrder]);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(
        `/api/kb/documents/${encodeURIComponent(deleteTarget.documentId)}`,
        { method: "DELETE" }
      );
      const rawText = await res.text();
      let data: { error?: string; removedChunks?: number } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        setDeleteError(
          data.error ||
            `Gagal menghapus dokumen (HTTP ${res.status}). Silakan coba lagi.`
        );
        setDeleting(false);
        return;
      }

      const deletedId = deleteTarget.documentId;
      const deletedName = deleteTarget.documentName;
      setDocuments((prev) => prev.filter((d) => d.documentId !== deletedId));
      setToast({
        type: "success",
        message: `Dokumen berhasil dihapus: "${deletedName}" (${data.removedChunks ?? 0} chunk dihapus dari knowledge base).`,
      });
      setDeleteTarget(null);
    } catch {
      setDeleteError("Terjadi kesalahan jaringan saat menghapus dokumen.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleReprocess(doc: DocumentRow) {
    setReprocessingId(doc.documentId);
    setToast(null);
    try {
      const res = await fetch(
        `/api/kb/documents/${encodeURIComponent(doc.documentId)}/reprocess`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok || !data.document) {
        setToast({
          type: "error",
          message: data.error || "Gagal memproses ulang dokumen.",
        });
        return;
      }
      await loadDocuments();
      if (data.indexed) {
        setToast({
          type: "success",
          message: `Dokumen "${doc.documentName}" berhasil diproses ulang dan diindeks ke knowledge base.`,
        });
      } else {
        setToast({
          type: "error",
          message:
            data.errorMessage ||
            `Pemrosesan ulang "${doc.documentName}" gagal.`,
        });
      }
    } catch {
      setToast({
        type: "error",
        message: "Terjadi kesalahan jaringan saat memproses ulang.",
      });
    } finally {
      setReprocessingId(null);
    }
  }

  const publishedCount = documents.filter((d) => d.status === "Published").length;
  const failedCount = documents.filter((d) => d.processingStatus === "failed").length;
  const totalChunks = documents.reduce((sum, d) => sum + d.chunkCount, 0);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar
        onSessionChange={(s) => {
          setRole(s.role);
        }}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-sky-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-800">
              <Database className="h-3.5 w-3.5" />
              Knowledge Management
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-slate-900">
              Dashboard Inventaris Dokumen
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Kelola dokumen sumber informasi chatbot, status pemrosesan knowledge base, dan hak akses publik/internal.
            </p>
          </div>
          {role === "admin" && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-sky-700"
              >
                <FilePlus2 className="h-4 w-4" />
                Tambahkan Dokumen
              </button>
              <Link
                href="/processing"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-slate-900 shadow-xs transition hover:bg-yellow-300"
              >
                Status Pemrosesan
              </Link>
            </div>
          )}
        </div>

        {toast && (
          <div
            className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-xs ${
              toast.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="rounded-lg p-1 hover:bg-black/5"
              aria-label="Tutup notifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {role !== "admin" ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center shadow-sm">
            <Lock className="mx-auto mb-3 h-10 w-10 text-red-600" />
            <h2 className="text-lg font-bold text-slate-900">
              {role === "asn"
                ? "Akses Ditolak: Fitur Khusus Administrator"
                : "Akses Terbatas untuk Administrator"}
            </h2>
            <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600">
              {role === "asn"
                ? "Anda saat ini masuk sebagai Pengguna (ASN). Menu Inventaris Dokumen, Tambah Dokumen, dan Hapus Dokumen hanya dapat diakses oleh Administrator."
                : "Untuk menjaga keamanan dokumen internal serta pengelolaan knowledge base, dashboard ini hanya dapat diakses oleh Administrator terautentikasi."}
            </p>
            {error && (
              <p className="mt-2 text-xs font-semibold text-red-700">{error}</p>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              >
                Kembali ke Chatbot
              </Link>
              {role === "public" && (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-sky-700"
                >
                  Masuk sebagai Admin
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-semibold text-slate-500">Total Dokumen</p>
                <p className="mt-1 text-2xl font-extrabold text-sky-700">
                  {documents.length}
                </p>
              </div>
              <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-semibold text-slate-500">Status Published</p>
                <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                  {publishedCount}
                </p>
              </div>
              <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-semibold text-slate-500">Gagal Diproses</p>
                <p className="mt-1 text-2xl font-extrabold text-red-600">
                  {failedCount}
                </p>
              </div>
              <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-semibold text-slate-500">Total Chunks Terindeks</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {totalChunks}
                </p>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="flex flex-col gap-3 rounded-2xl border border-sky-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama dokumen, deskripsi, ID, kategori, atau pengunggah..."
                  className="w-full rounded-xl border border-sky-200 bg-sky-50/40 py-2 pr-3 pl-9 text-sm focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Filter className="h-4 w-4 text-sky-600" />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Kategori</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <select
                  value={processingFilter}
                  onChange={(e) =>
                    setProcessingFilter(
                      e.target.value as "ALL" | ProcessingStatus
                    )
                  }
                  className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Status Proses</option>
                  <option value="indexed">Berhasil diproses</option>
                  <option value="processing">Sedang diproses</option>
                  <option value="waiting">Menunggu diproses</option>
                  <option value="failed">Gagal diproses</option>
                  <option value="skipped_inactive">Non-Aktif</option>
                </select>
                <select
                  value={accessFilter}
                  onChange={(e) =>
                    setAccessFilter(
                      e.target.value as "ALL" | "PUBLIC" | "INTERNAL"
                    )
                  }
                  className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Mode</option>
                  <option value="PUBLIC">PUBLIC</option>
                  <option value="INTERNAL">INTERNAL</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setSortOrder((prev) =>
                      prev === "newest" ? "oldest" : "newest"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-sky-50"
                >
                  <ArrowUpDown className="h-3.5 w-3.5 text-sky-600" />
                  {sortOrder === "newest" ? "Terbaru" : "Terlama"}
                </button>
              </div>
            </div>

            {/* Table / Empty / Loading */}
            <div className="overflow-x-auto rounded-2xl border border-sky-200 bg-white shadow-sm">
              {loading ? (
                <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
                  Memuat inventaris dokumen...
                </div>
              ) : filtered.length === 0 ? (
                <div className="p-10 text-center">
                  <FileText className="mx-auto mb-2 h-10 w-10 text-slate-300" />
                  <p className="text-sm font-bold text-slate-700">
                    Belum ada dokumen yang sesuai
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Ubah kata kunci pencarian/filter atau klik &ldquo;Tambahkan Dokumen&rdquo; untuk mengunggah dokumen baru.
                  </p>
                </div>
              ) : (
                <>
                  {/* Tampilan Mobile (Kartu Responsif) */}
                  <div className="divide-y divide-sky-100 md:hidden">
                    {paginatedDocs.map((doc) => {
                      const badge = getProcessingStatusBadge(doc.processingStatus);
                      const BadgeIcon = badge.icon;
                      const displayDate = doc.uploadedAt || doc.updatedAt;
                      return (
                        <div key={doc.documentId} className="space-y-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2">
                              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                              <div>
                                <div className="font-bold text-slate-900">
                                  {doc.documentName}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {doc.documentId} • {doc.category} • {doc.format.toUpperCase()} ({formatFileSize(doc.fileSize)})
                                </div>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                doc.accessMode === "INTERNAL"
                                  ? "bg-yellow-100 text-yellow-900"
                                  : "bg-sky-100 text-sky-800"
                              }`}
                            >
                              {doc.accessMode}
                            </span>
                          </div>
                          {doc.description && (
                            <p className="text-xs text-slate-600">{doc.description}</p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${badge.className}`}
                            >
                              <BadgeIcon
                                className={`h-3 w-3 ${
                                  doc.processingStatus === "processing" ? "animate-spin" : ""
                                }`}
                              />
                              {badge.label}
                            </span>
                            <span className="text-slate-500">
                              {doc.chunkCount} chunks • {new Date(displayDate).toLocaleDateString("id-ID")}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Link
                              href={`/knowledge/${doc.documentId}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-bold text-white"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Detail
                            </Link>
                            <a
                              href={`/api/kb/documents/${encodeURIComponent(doc.documentId)}/download`}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-bold text-sky-700"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Unduh
                            </a>
                            {doc.processingStatus === "failed" && (
                              <button
                                type="button"
                                disabled={reprocessingId === doc.documentId}
                                onClick={() => handleReprocess(doc)}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Proses Ulang
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(doc);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 ring-1 ring-red-200"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Hapus
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Tampilan Desktop (Tabel) */}
                  <table className="hidden w-full min-w-[1050px] text-left text-sm md:table">
                  <thead className="border-b border-sky-100 bg-sky-50 text-xs font-bold uppercase text-sky-900">
                    <tr>
                      <th className="px-4 py-3">Dokumen &amp; Deskripsi</th>
                      <th className="px-4 py-3">Kategori &amp; Format</th>
                      <th className="px-4 py-3">Mode &amp; Status</th>
                      <th className="px-4 py-3">Pengunggah &amp; Tanggal</th>
                      <th className="px-4 py-3">Status Pemrosesan</th>
                      <th className="px-4 py-3">Chunks</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {paginatedDocs.map((doc) => {
                      const badge = getProcessingStatusBadge(doc.processingStatus);
                      const BadgeIcon = badge.icon;
                      const displayDate = doc.uploadedAt || doc.updatedAt;
                      return (
                        <tr key={doc.documentId} className="hover:bg-sky-50/50">
                          <td className="max-w-xs px-4 py-3">
                            <div className="flex items-start gap-2.5">
                              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                              <div>
                                <div className="font-bold text-slate-900">
                                  {doc.documentName}
                                </div>
                                {doc.description && (
                                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                                    {doc.description}
                                  </p>
                                )}
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  {doc.documentId} • {doc.documentNumber}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="font-bold capitalize text-slate-800">
                              {doc.category}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-slate-500">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold uppercase text-slate-700">
                                {doc.format}
                              </span>
                              <span>{formatFileSize(doc.fileSize)}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  doc.accessMode === "INTERNAL"
                                    ? "bg-yellow-100 text-yellow-900 ring-1 ring-yellow-300"
                                    : "bg-sky-100 text-sky-800"
                                }`}
                              >
                                {doc.accessMode}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-600">
                                {doc.status} • v{doc.version}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            <div className="font-semibold text-slate-800">
                              {doc.uploadedBy || doc.unitKerja || "Administrator"}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {new Date(displayDate).toLocaleString("id-ID")}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.className}`}
                            >
                              <BadgeIcon
                                className={`h-3.5 w-3.5 ${
                                  doc.processingStatus === "processing"
                                    ? "animate-spin"
                                    : ""
                                }`}
                              />
                              {badge.label}
                            </span>
                            {doc.processingStatus === "failed" &&
                              doc.errorMessage && (
                                <p className="mt-1 max-w-[200px] text-[11px] text-red-600">
                                  {doc.errorMessage}
                                </p>
                              )}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-800">
                            {doc.chunkCount}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <Link
                                href={`/knowledge/${doc.documentId}`}
                                title="Lihat detail"
                                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-sky-700"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Detail
                              </Link>
                              <a
                                href={`/api/kb/documents/${encodeURIComponent(doc.documentId)}/download`}
                                title="Unduh dokumen"
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-bold text-sky-700 transition hover:bg-sky-50"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Unduh
                              </a>
                              {doc.processingStatus === "failed" && (
                                <button
                                  type="button"
                                  disabled={reprocessingId === doc.documentId}
                                  onClick={() => handleReprocess(doc)}
                                  title="Proses ulang dokumen"
                                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-amber-600 disabled:opacity-50"
                                >
                                  <RefreshCw
                                    className={`h-3.5 w-3.5 ${
                                      reprocessingId === doc.documentId
                                        ? "animate-spin"
                                        : ""
                                    }`}
                                  />
                                  Proses Ulang
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(doc);
                                }}
                                title="Hapus dokumen"
                                className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 ring-1 ring-red-200 transition hover:bg-red-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  </table>
                </>
              )}
            </div>

            {/* Pagination */}
            {filtered.length > PAGE_SIZE && (
              <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-white px-4 py-3 text-xs text-slate-600 sm:flex-row">
                <span>
                  Menampilkan {(safePage - 1) * PAGE_SIZE + 1}&ndash;
                  {Math.min(safePage * PAGE_SIZE, filtered.length)} dari{" "}
                  <strong>{filtered.length}</strong> dokumen
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 px-3 py-1.5 font-bold text-slate-700 hover:bg-sky-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Sebelumnya
                  </button>
                  <span className="font-bold text-slate-800">
                    Hal {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 px-3 py-1.5 font-bold text-slate-700 hover:bg-sky-50 disabled:opacity-40"
                  >
                    Berikutnya
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <UploadDocumentModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSuccess={(res) => {
          void loadDocuments();
          setToast({
            type: res.indexed || res.document.status !== "Published" ? "success" : "error",
            message: res.indexed
              ? `Dokumen "${res.document.documentName}" berhasil diunggah dan diindeks (${res.document.chunkCount} chunk).`
              : res.document.status !== "Published"
                ? `Dokumen "${res.document.documentName}" disimpan sebagai ${res.document.status}.`
                : `Dokumen disimpan tetapi gagal diindeks: ${res.errorMessage || "Kesalahan pemrosesan"}.`,
          });
        }}
      />

      <DeleteDocumentModal
        isOpen={Boolean(deleteTarget)}
        documentId={deleteTarget?.documentId ?? ""}
        documentName={deleteTarget?.documentName ?? ""}
        deleting={deleting}
        error={deleteError}
        onCancel={() => {
          if (!deleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        onConfirm={handleConfirmDelete}
      />

      <AuthModal
        isOpen={authOpen}
        defaultTab="admin"
        onClose={() => setAuthOpen(false)}
        onSuccess={(s) => {
          setRole(s.role);
        }}
      />
    </div>
  );
}

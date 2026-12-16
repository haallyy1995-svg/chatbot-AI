"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Database,
  Eye,
  FileText,
  Filter,
  Lock,
  Search,
  ShieldAlert,
} from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { Navbar } from "@/components/Navbar";
import type { UserRole } from "@/types/chat";
import type { KnowledgeDocumentSummary } from "@/types/knowledge";

type DocumentRow = Omit<KnowledgeDocumentSummary, "filePath">;

export function KnowledgeDashboard() {
  const [role, setRole] = useState<UserRole>("public");
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const [search, setSearch] = useState("");
  const [accessFilter, setAccessFilter] = useState<"ALL" | "PUBLIC" | "INTERNAL">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "Published" | "Draft" | "Archived">("ALL");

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

  const filtered = documents.filter((doc) => {
    if (accessFilter !== "ALL" && doc.accessMode !== accessFilter) return false;
    if (statusFilter !== "ALL" && doc.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${doc.documentId} ${doc.documentName} ${doc.documentNumber} ${doc.category} ${doc.unitKerja}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const publishedCount = documents.filter((d) => d.status === "Published").length;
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
              Pantau metadata resmi, versi dokumen, status aktif/non-aktif, jumlah chunks, dan pembaruan indeks.
            </p>
          </div>
          <Link
            href="/processing"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-slate-900 shadow-xs transition hover:bg-yellow-300"
          >
            Lihat Status Pemrosesan
          </Link>
        </div>

        {role !== "admin" ? (
          <div className="rounded-2xl border border-yellow-300 bg-yellow-50 p-6 text-center shadow-sm">
            <Lock className="mx-auto mb-3 h-10 w-10 text-yellow-700" />
            <h2 className="text-lg font-bold text-slate-900">
              Akses Terbatas untuk Administrator
            </h2>
            <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600">
              Untuk menjaga keamanan dokumen internal serta dokumen berstatus Draft/Archived, dashboard Knowledge Base hanya dapat diakses oleh Administrator terautentikasi.
            </p>
            {error && (
              <p className="mt-2 text-xs font-semibold text-red-700">{error}</p>
            )}
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-sky-700"
            >
              Masuk sebagai Admin
            </button>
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
                <p className="text-xs font-semibold text-slate-500">Non-Aktif (Draft/Archived)</p>
                <p className="mt-1 text-2xl font-extrabold text-amber-600">
                  {documents.length - publishedCount}
                </p>
              </div>
              <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-semibold text-slate-500">Total Chunks Terindeks</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {totalChunks}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border border-sky-200 bg-white p-4 shadow-xs md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari ID, nama dokumen, nomor dokumen, unit kerja..."
                  className="w-full rounded-xl border border-sky-200 bg-sky-50/40 py-2 pr-3 pl-9 text-sm focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Filter className="h-4 w-4 text-sky-600" />
                <select
                  value={accessFilter}
                  onChange={(e) =>
                    setAccessFilter(e.target.value as "ALL" | "PUBLIC" | "INTERNAL")
                  }
                  className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Mode</option>
                  <option value="PUBLIC">PUBLIC</option>
                  <option value="INTERNAL">INTERNAL</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as "ALL" | "Published" | "Draft" | "Archived"
                    )
                  }
                  className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="Published">Published</option>
                  <option value="Draft">Draft</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-sky-200 bg-white shadow-sm">
              {loading ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Memuat inventaris dokumen...
                </div>
              ) : (
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="border-b border-sky-100 bg-sky-50 text-xs font-bold uppercase text-sky-900">
                    <tr>
                      <th className="px-4 py-3">Dokumen</th>
                      <th className="px-4 py-3">Mode</th>
                      <th className="px-4 py-3">Versi</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Chunks</th>
                      <th className="px-4 py-3">Pemrosesan</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {filtered.map((doc) => (
                      <tr key={doc.documentId} className="hover:bg-sky-50/50">
                        <td className="px-4 py-3">
                          <div className="flex items-start gap-2.5">
                            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                            <div>
                              <div className="font-bold text-slate-900">
                                {doc.documentName}
                              </div>
                              <div className="text-xs text-slate-500">
                                {doc.documentId} • {doc.documentNumber} • {doc.category}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              doc.accessMode === "INTERNAL"
                                ? "bg-yellow-100 text-yellow-900 ring-1 ring-yellow-300"
                                : "bg-sky-100 text-sky-800"
                            }`}
                          >
                            {doc.accessMode}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">
                          v{doc.version}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              doc.status === "Published"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {doc.status === "Published" ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <ShieldAlert className="h-3 w-3" />
                            )}
                            {doc.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-800">
                          {doc.chunkCount}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <div>{doc.processingStatus}</div>
                          <div className="text-[11px] text-slate-400">
                            {new Date(doc.updatedAt).toLocaleString("id-ID")}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/knowledge/${doc.documentId}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-sky-700"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Detail
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </main>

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

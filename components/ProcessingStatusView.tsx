"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, AlertTriangle, CheckCircle2, Cpu, GitBranch, Lock } from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { Navbar } from "@/components/Navbar";
import type { UserRole } from "@/types/chat";
import type { FailedDocumentReport, KnowledgeDocumentSummary } from "@/types/knowledge";

interface StatusPayload {
  schemaVersion: string;
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  embeddingStatus: string;
  chunkTargetTokens: number;
  chunkOverlapTokens: number;
  totalDocuments: number;
  publishedDocuments: number;
  inactiveDocuments: number;
  totalChunks: number;
  failedDocuments: FailedDocumentReport[];
  documents: Omit<KnowledgeDocumentSummary, "filePath">[];
}

export function ProcessingStatusView() {
  const [role, setRole] = useState<UserRole>("public");
  const [statusData, setStatusData] = useState<StatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch("/api/kb/status")
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Akses ditolak.");
          setStatusData(null);
          return;
        }
        setStatusData(data);
      })
      .catch(() => {
        if (active) setError("Gagal mengambil status pemrosesan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [role]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar onSessionChange={(s) => setRole(s.role)} />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <div className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-yellow-100 px-3 py-1 text-xs font-bold text-yellow-900">
            <Activity className="h-3.5 w-3.5" />
            Pipeline Pemrosesan Lokal &rarr; Git &rarr; Vercel
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900">
            Status Pemrosesan Knowledge Base
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pemrosesan dokumen, OCR offline, chunking, dan embedding dilakukan secara lokal sebelum commit ke Git agar kompatibel penuh dengan runtime stateless Vercel.
          </p>
        </div>

        {role !== "admin" ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center shadow-sm">
            <Lock className="mx-auto mb-2 h-9 w-9 text-red-600" />
            <h2 className="text-lg font-bold text-slate-900">
              {role === "asn"
                ? "Akses Ditolak: Fitur Khusus Administrator"
                : "Akses Khusus Administrator"}
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
              {role === "asn"
                ? "Anda saat ini masuk sebagai Pengguna (ASN). Halaman status pemrosesan Knowledge Base hanya dapat diakses oleh Administrator."
                : "Masuk sebagai Admin untuk memantau konfigurasi embedding, log kegagalan dokumen, dan status indeks."}
            </p>
            {error && <p className="mt-2 text-xs font-semibold text-red-700">{error}</p>}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              >
                Kembali ke Chatbot
              </Link>
              {role === "public" && (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-sky-700"
                >
                  Masuk sebagai Admin
                </button>
              )}
            </div>
          </div>
        ) : loading ? (
          <div className="rounded-2xl border border-sky-200 bg-white p-8 text-center text-sm text-slate-500">
            Memuat status pemrosesan...
          </div>
        ) : statusData ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-700">
                  <Cpu className="h-4 w-4" />
                  Model &amp; Dimensi Embedding
                </div>
                <p className="mt-2 text-base font-extrabold text-slate-900">
                  {statusData.embeddingModel} ({statusData.embeddingDimensions}d)
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Status vektor: <span className="font-bold">{statusData.embeddingStatus}</span>
                </p>
              </div>

              <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-700">
                  <Activity className="h-4 w-4" />
                  Konfigurasi Chunking
                </div>
                <p className="mt-2 text-base font-extrabold text-slate-900">
                  {statusData.chunkTargetTokens} token / overlap {statusData.chunkOverlapTokens}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Total chunks aktif: {statusData.totalChunks}
                </p>
              </div>

              <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-700">
                  <GitBranch className="h-4 w-4" />
                  Terakhir Dibangun
                </div>
                <p className="mt-2 text-base font-extrabold text-slate-900">
                  {new Date(statusData.generatedAt).toLocaleString("id-ID")}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Skema manifest v{statusData.schemaVersion}
                </p>
              </div>
            </div>

            {statusData.failedDocuments.length > 0 ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
                <h2 className="flex items-center gap-2 text-sm font-bold text-red-800">
                  <AlertTriangle className="h-4 w-4" />
                  Dokumen Gagal Diproses ({statusData.failedDocuments.length})
                </h2>
                <ul className="mt-2 space-y-1 text-xs text-red-700">
                  {statusData.failedDocuments.map((f) => (
                    <li key={f.documentId}>
                      <strong>{f.documentId}</strong> ({f.documentName}): {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                Tidak ada dokumen gagal pada pemrosesan indeks terakhir.
              </div>
            )}

            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-xs text-slate-700">
              <strong>Alur Pembaruan Dokumen (Tanpa Persistent Runtime Storage):</strong>{" "}
              Tambahkan/perbarui dokumen di folder <code>knowledge-base/</code> dan{" "}
              <code>manifest.json</code>, jalankan <code>npm run kb:validate</code> serta{" "}
              <code>npm run kb:build</code> secara lokal, lalu commit{" "}
              <code>src/generated/kb-index.json</code> ke Git dan lakukan deployment ulang di Vercel.
            </div>
          </>
        ) : null}
      </main>

      <AuthModal
        isOpen={authOpen}
        defaultTab="admin"
        onClose={() => setAuthOpen(false)}
        onSuccess={(s) => setRole(s.role)}
      />
    </div>
  );
}

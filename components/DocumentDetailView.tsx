"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, Layers, Lock } from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { Navbar } from "@/components/Navbar";
import type { UserRole } from "@/types/chat";
import type { KnowledgeChunk, KnowledgeDocumentSummary } from "@/types/knowledge";

type SafeDoc = Omit<KnowledgeDocumentSummary, "filePath">;
type SafeChunk = Omit<KnowledgeChunk, "embedding">;

export function DocumentDetailView({ documentId }: { documentId: string }) {
  const [role, setRole] = useState<UserRole>("public");
  const [doc, setDoc] = useState<SafeDoc | null>(null);
  const [chunks, setChunks] = useState<SafeChunk[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch(`/api/kb/documents/${encodeURIComponent(documentId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Gagal memuat detail dokumen.");
          setDoc(null);
          return;
        }
        setDoc(data.document);
        setChunks(data.chunks || []);
      })
      .catch(() => {
        if (active) setError("Terjadi kesalahan jaringan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [documentId, role]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar onSessionChange={(s) => setRole(s.role)} />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <Link
          href="/knowledge"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-sky-700 hover:text-sky-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Dashboard Knowledge Base
        </Link>

        {role !== "admin" ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center shadow-sm">
            <Lock className="mx-auto mb-2 h-9 w-9 text-red-600" />
            <h1 className="text-lg font-bold text-slate-900">
              {role === "asn"
                ? "Akses Ditolak: Fitur Khusus Administrator"
                : "Akses Detail Dokumen Memerlukan Login Admin"}
            </h1>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
              {role === "asn"
                ? "Anda saat ini masuk sebagai Pengguna (ASN). Pengelolaan dan detail dokumen Knowledge Base hanya dapat diakses oleh Administrator."
                : "Silakan masuk sebagai Administrator untuk melihat detail dokumen, atau kembali ke halaman Chatbot."}
            </p>
            {error && <p className="mt-2 text-xs font-semibold text-red-700">{error}</p>}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              >
                Kembali ke Chatbot
              </Link>
              {role === "public" && (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-sky-700"
                >
                  Masuk sebagai Admin
                </button>
              )}
            </div>
          </div>
        ) : loading ? (
          <div className="rounded-2xl border border-sky-200 bg-white p-8 text-center text-sm text-slate-500">
            Memuat detail dokumen...
          </div>
        ) : error || !doc ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-medium text-red-700">
            {error || "Dokumen tidak ditemukan."}
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-sky-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-800">
                    <FileText className="h-3.5 w-3.5" />
                    {doc.documentId}
                  </span>
                  <h1 className="mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl">
                    {doc.documentName}
                  </h1>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    doc.status === "Published"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {doc.status}
                </span>
              </div>

              <div className="mt-5 grid gap-3 border-t border-sky-100 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <span className="text-xs text-slate-500">Nomor Dokumen</span>
                  <p className="font-semibold text-slate-900">{doc.documentNumber}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Kategori &amp; Format</span>
                  <p className="font-semibold text-slate-900">
                    {doc.category} ({doc.format.toUpperCase()})
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Mode Akses</span>
                  <p className="font-semibold text-slate-900">{doc.accessMode}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Versi &amp; Tanggal Berlaku</span>
                  <p className="font-semibold text-slate-900">
                    v{doc.version} ({doc.effectiveDate})
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Unit Kerja</span>
                  <p className="font-semibold text-slate-900">{doc.unitKerja}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Status Pemrosesan &amp; OCR</span>
                  <p className="font-semibold text-slate-900">
                    {doc.processingStatus} • OCR: {doc.ocrUsed ? "Ya" : "Tidak"}
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Layers className="h-5 w-5 text-sky-600" />
                Daftar Chunks ({chunks.length})
              </h2>

              {chunks.length === 0 ? (
                <div className="rounded-2xl border border-sky-200 bg-white p-5 text-sm text-slate-600">
                  Dokumen ini tidak memiliki chunk aktif di indeks RAG (kemungkinan berstatus non-Published atau gagal diproses).
                </div>
              ) : (
                chunks.map((chunk) => (
                  <div
                    key={chunk.id}
                    className="rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-sky-800">
                        Chunk #{chunk.chunkIndex + 1} • Halaman {chunk.pageNumber} •{" "}
                        {chunk.sectionOrArticle}
                      </span>
                      <span className="rounded-full bg-yellow-100 px-2.5 py-0.5 font-semibold text-yellow-900">
                        ~{chunk.tokenEstimate} token
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                      {chunk.content}
                    </p>
                  </div>
                ))
              )}
            </section>
          </>
        )}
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

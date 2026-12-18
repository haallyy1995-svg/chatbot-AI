"use client";

import React, { useCallback, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  Loader2,
  Lock,
  PlusCircle,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { Navbar } from "@/components/Navbar";
import type { ChatMode, SourceReference, UserRole } from "@/types/chat";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode: ChatMode;
  sources?: SourceReference[];
  noSourceFound?: boolean;
  timestamp: string;
}

const PUBLIC_PROMPTS = [
  "Apa saja persyaratan mengurus surat rekomendasi pendirian koperasi?",
  "Berapa biaya dan lama waktu penyelesaian layanan rekomendasi koperasi?",
  "Kapan jam operasional loket pelayanan tatap muka dan ke mana saya bisa melapor jika ada kendala?",
];

const INTERNAL_PROMPTS = [
  "Bagaimana prosedur dan syarat penerbitan Surat Tugas ASN untuk diklat?",
  "Apa ketentuan izin keluar kantor saat jam kerja bagi ASN?",
  "Bagaimana sistematika laporan hasil tugas atau perjalanan dinas ASN?",
];

export function ChatWorkspace() {
  const [role, setRole] = useState<UserRole>("public");
  const [mode, setMode] = useState<ChatMode>("PUBLIC");
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const handleSessionChange = useCallback(
    (session: { role: UserRole; username: string }) => {
      setRole(session.role);
      if (session.role === "public" && mode === "INTERNAL") {
        setMode("PUBLIC");
      }
    },
    [mode]
  );

  function handleSelectMode(targetMode: ChatMode) {
    setError(null);
    if (targetMode === "INTERNAL" && role === "public") {
      setAuthModalOpen(true);
      return;
    }
    setMode(targetMode);
  }

  function handleNewConversation() {
    setMessages([]);
    setError(null);
    setQuestion("");
  }

  async function submitQuestion(textToSubmit: string) {
    const trimmed = textToSubmit.trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: UiMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      mode,
      timestamp: new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setQuestion("");
    setLoading(true);

    // Kirim maksimal 10 pesan riwayat terakhir sesuai pembatasan keamanan
    const historyPayload = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content.slice(0, 1500),
    }));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          mode,
          history: historyPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Terjadi kesalahan saat memproses pertanyaan.");
        return;
      }

      const assistantMsg: UiMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: data.answer,
        mode: data.mode,
        sources: data.sources || [],
        noSourceFound: Boolean(data.noSourceFound),
        timestamp: new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setExpandedSources((prev) => ({ ...prev, [assistantMsg.id]: true }));
      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } catch {
      setError("Gagal menghubungi server. Periksa koneksi Anda dan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  const activePrompts = mode === "INTERNAL" ? INTERNAL_PROMPTS : PUBLIC_PROMPTS;

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar onSessionChange={handleSessionChange} />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
        {/* Banner & Pemilih Mode */}
        <section className="rounded-2xl border border-sky-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-yellow-100 px-3 py-1 text-xs font-bold text-yellow-800 ring-1 ring-yellow-300">
                <Sparkles className="h-3.5 w-3.5 text-yellow-600" />
                Berbasis Dokumen Resmi Instansi (RAG + Gemini)
              </div>
              <h1 className="mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl">
                Asisten Cerdas Hallo Sobatku
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Jawaban disusun hanya dari dokumen berstatus{" "}
                <span className="font-semibold text-sky-700">Published</span>{" "}
                beserta sitasi nomor dokumen, versi, dan halaman.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex rounded-xl border border-sky-200 bg-sky-50 p-1">
                <button
                  type="button"
                  onClick={() => handleSelectMode("PUBLIC")}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                    mode === "PUBLIC"
                      ? "bg-sky-600 text-white shadow-xs"
                      : "text-slate-700 hover:text-sky-700"
                  }`}
                >
                  <Globe className="h-4 w-4" />
                  Mode Publik
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMode("INTERNAL")}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                    mode === "INTERNAL"
                      ? "bg-yellow-400 text-slate-900 shadow-xs"
                      : "text-slate-700 hover:text-sky-700"
                  }`}
                >
                  {role === "public" ? (
                    <Lock className="h-4 w-4" />
                  ) : (
                    <Briefcase className="h-4 w-4" />
                  )}
                  Mode Internal ASN
                </button>
              </div>

              <button
                type="button"
                onClick={handleNewConversation}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-xs font-bold text-sky-700 transition hover:bg-sky-50 sm:text-sm"
              >
                <PlusCircle className="h-4 w-4" />
                Percakapan Baru
              </button>
            </div>
          </div>
        </section>

        {/* Area Percakapan */}
        <section className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-sky-100 bg-gradient-to-r from-sky-50 to-yellow-50/70 px-5 py-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  mode === "INTERNAL" ? "bg-yellow-500" : "bg-sky-500"
                }`}
              />
              {mode === "INTERNAL"
                ? "Mode Internal ASN: SOP, Regulasi Internal, Administrasi & Template"
                : "Mode Publik: Informasi Layanan, Persyaratan, Alur, Biaya, FAQ & Kontak"}
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              Riwayat sementara sesi browser
            </span>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
            {messages.length === 0 ? (
              <div className="mx-auto max-w-2xl py-8 text-center">
                <div className="mx-auto mb-4 h-20 w-20 overflow-hidden rounded-full bg-sky-600 shadow-md ring-4 ring-yellow-300/90">
                  <img
                    src="/images/sobatku-avatar.jpg"
                    alt="Avatar Hallo Sobatku"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {mode === "INTERNAL"
                    ? "Siap membantu tugas administrasi dan SOP ASN"
                    : "Halo! Ada informasi pelayanan publik yang ingin ditanyakan?"}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  Ajukan pertanyaan di bawah ini atau pilih salah satu contoh topik cepat:
                </p>

                <div className="mt-5 grid gap-2.5 text-left">
                  {activePrompts.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => void submitQuestion(sample)}
                      className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-3 text-sm font-medium text-slate-800 transition hover:border-sky-400 hover:bg-yellow-50"
                    >
                      <span>{sample}</span>
                      <Send className="h-4 w-4 shrink-0 text-sky-600" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === "user";
                const showSources = expandedSources[msg.id] ?? false;

                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {!isUser && (
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-sky-600 shadow-xs ring-2 ring-sky-200">
                        <img
                          src="/images/sobatku-avatar.jpg"
                          alt="Hallo Sobatku"
                          className="h-full w-full object-cover object-top"
                        />
                      </div>
                    )}

                    <div
                      className={`max-w-3xl rounded-2xl px-4 py-3.5 text-sm leading-relaxed shadow-xs ${
                        isUser
                          ? "bg-sky-600 text-white"
                          : "border border-sky-200 bg-slate-50/70 text-slate-800"
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-4 text-[11px] opacity-80">
                        <span className="font-bold">
                          {isUser ? "Anda" : "Hallo Sobatku"} • {msg.mode}
                        </span>
                        <span>{msg.timestamp}</span>
                      </div>

                      <div className="whitespace-pre-wrap">{msg.content}</div>

                      {!isUser && msg.sources && msg.sources.length > 0 && (
                        <div className="mt-4 border-t border-sky-200/80 pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSources((prev) => ({
                                ...prev,
                                [msg.id]: !showSources,
                              }))
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-yellow-100 px-2.5 py-1 text-xs font-bold text-yellow-900 ring-1 ring-yellow-300 transition hover:bg-yellow-200"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            Referensi Sumber ({msg.sources.length})
                            {showSources ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>

                          {showSources && (
                            <div className="mt-2.5 grid gap-2">
                              {msg.sources.map((src) => (
                                <div
                                  key={src.chunkId}
                                  className="rounded-xl border border-sky-200 bg-white p-3 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 font-bold text-sky-800">
                                      <FileText className="h-3.5 w-3.5 text-sky-600" />
                                      {src.documentName}
                                    </span>
                                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                                      Skor: {(src.similarityScore * 100).toFixed(1)}%
                                    </span>
                                  </div>
                                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                                    <span>No: {src.documentNumber}</span>
                                    <span>Versi: {src.version}</span>
                                    <span>Halaman: {src.pageNumber}</span>
                                    <span>Bagian: {src.sectionOrArticle}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {isUser && (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-yellow-400 text-slate-900 shadow-xs">
                        <User className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {loading && (
              <div className="flex items-center gap-3">
                <div className="relative h-9 w-9 shrink-0">
                  <img
                    src="/images/sobatku-avatar.jpg"
                    alt="Hallo Sobatku sedang mengetik"
                    className="h-full w-full rounded-full object-cover object-top ring-2 ring-sky-300"
                  />
                  <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-sky-600 text-white ring-2 ring-white">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  </span>
                </div>
                <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-800">
                  Menelusuri indeks pengetahuan dan menyusun jawaban berbasis sumber resmi...
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="mx-4 mb-3 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 sm:mx-6">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Form Input */}
          <form
            onSubmit={handleFormSubmit}
            className="border-t border-sky-100 bg-sky-50/50 p-3 sm:p-4"
          >
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={1000}
                disabled={loading}
                placeholder={
                  mode === "INTERNAL"
                    ? "Tanyakan SOP, aturan jam kerja, laporan, atau template ASN..."
                    : "Tanyakan persyaratan layanan, alur, biaya, jam buka, atau kontak resmi..."
                }
                className="flex-1 rounded-xl border border-sky-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-2xs focus:border-sky-500 focus:outline-none disabled:bg-slate-100"
              />
              <button
                type="submit"
                disabled={loading || question.trim().length < 3}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Kirim
              </button>
            </div>
          </form>
        </section>
      </main>

      <AuthModal
        isOpen={authModalOpen}
        defaultTab="asn"
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(s) => {
          setRole(s.role);
          if (s.role === "asn" || s.role === "admin") {
            setMode("INTERNAL");
          }
        }}
      />
    </div>
  );
}

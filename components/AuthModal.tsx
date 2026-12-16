"use client";

import React, { useState } from "react";
import { KeyRound, Lock, ShieldCheck, X } from "lucide-react";
import type { UserRole } from "@/types/chat";

interface AuthModalProps {
  isOpen: boolean;
  defaultTab?: "asn" | "admin";
  onClose: () => void;
  onSuccess: (session: { role: UserRole; username: string }) => void;
}

export function AuthModal({
  isOpen,
  defaultTab = "asn",
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [tab, setTab] = useState<"asn" | "admin">(defaultTab);
  const [accessCode, setAccessCode] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const payload =
        tab === "asn"
          ? { loginType: "asn", accessCode }
          : { loginType: "admin", username, password };

      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal melakukan autentikasi.");
        return;
      }

      onSuccess({ role: data.role, username: data.username });
      setAccessCode("");
      setPassword("");
      onClose();
    } catch {
      setError("Gagal terhubung ke server autentikasi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-sky-600 to-sky-500 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-yellow-400 text-slate-900 shadow-xs">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold">Autentikasi Akses</h2>
              <p className="text-xs text-sky-100">
                Verifikasi peran ASN atau Admin Knowledge Base
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-sky-100 transition hover:bg-sky-700/60 hover:text-white"
            aria-label="Tutup dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-sky-50 p-1">
            <button
              type="button"
              onClick={() => {
                setTab("asn");
                setError(null);
              }}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                tab === "asn"
                  ? "bg-white text-sky-700 shadow-xs ring-1 ring-sky-200"
                  : "text-slate-600 hover:text-sky-700"
              }`}
            >
              Akses ASN (Internal)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("admin");
                setError(null);
              }}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                tab === "admin"
                  ? "bg-white text-sky-700 shadow-xs ring-1 ring-sky-200"
                  : "text-slate-600 hover:text-sky-700"
              }`}
            >
              Admin Knowledge Base
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === "asn" ? (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Kode Akses ASN
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-sky-500" />
                  <input
                    type="password"
                    required
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="Masukkan kode akses kedinasan ASN"
                    className="w-full rounded-xl border border-sky-200 bg-sky-50/40 py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Diperlukan untuk mengakses dokumen SOP, regulasi internal, dan template kedinasan di Mode Internal.
                </p>
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Username Admin
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin_sobatku"
                    className="w-full rounded-xl border border-sky-200 bg-sky-50/40 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Password Admin
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-sky-500" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-sky-200 bg-sky-50/40 py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-sky-700 disabled:opacity-60"
            >
              {loading ? "Memverifikasi..." : "Masuk & Verifikasi Sesi"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

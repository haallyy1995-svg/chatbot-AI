"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bot,
  Database,
  LogIn,
  LogOut,
  Menu,
  Shield,
  X,
} from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import type { UserRole } from "@/types/chat";

interface NavbarProps {
  onSessionChange?: (session: { role: UserRole; username: string }) => void;
}

export function Navbar({ onSessionChange }: NavbarProps) {
  const pathname = usePathname();
  const [role, setRole] = useState<UserRole>("public");
  const [username, setUsername] = useState<string>("Tamu Publik");
  const [authOpen, setAuthOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const onSessionChangeRef = useRef(onSessionChange);
  onSessionChangeRef.current = onSessionChange;

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const nextRole: UserRole = data.role || "public";
        const nextUser: string = data.username || "Tamu Publik";
        setRole(nextRole);
        setUsername(nextUser);
        onSessionChangeRef.current?.({ role: nextRole, username: nextUser });
      })
      .catch(() => {
        // Pertahankan default tamu publik
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/session", { method: "DELETE" });
    setRole("public");
    setUsername("Tamu Publik");
    onSessionChange?.({ role: "public", username: "Tamu Publik" });
  }

  const navItems =
    role === "admin"
      ? [
          { href: "/", label: "Chatbot", icon: Bot },
          { href: "/knowledge", label: "Inventaris Dokumen", icon: Database },
          { href: "/processing", label: "Status Pemrosesan", icon: Activity },
        ]
      : [{ href: "/", label: "Chatbot", icon: Bot }];

  const roleBadge =
    role === "admin"
      ? "bg-yellow-400 text-slate-900"
      : role === "asn"
        ? "bg-sky-100 text-sky-900"
        : "bg-sky-700/60 text-sky-100";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-sky-200/80 bg-gradient-to-r from-sky-700 via-sky-600 to-sky-500 text-white shadow-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-10 w-10 overflow-hidden rounded-full bg-sky-600 shadow-sm ring-2 ring-yellow-300">
              <img
                src="/images/sobatku-avatar.jpg"
                alt="Logo Hallo Sobatku"
                className="h-full w-full object-cover object-top"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight">
                  Hallo Sobatku
                </span>
                <span className="hidden rounded-full bg-yellow-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-900 sm:inline-block">
                  Smart Assistant
                </span>
              </div>
              <p className="text-[11px] text-sky-100">
                Asisten Kerja ASN &amp; Informasi Pelayanan Publik
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1.5 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                    isActive
                      ? "bg-yellow-400 text-slate-900 shadow-xs"
                      : "text-sky-50 hover:bg-sky-500/50"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${roleBadge}`}
            >
              <Shield className="h-3.5 w-3.5" />
              {username}
            </span>
            {role === "public" ? (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-yellow-300 bg-yellow-400 px-3 py-1.5 text-xs font-bold text-slate-900 transition hover:bg-yellow-300"
              >
                <LogIn className="h-3.5 w-3.5" />
                Masuk ASN / Admin
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300/60 bg-sky-800/40 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-800/70"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenu((v) => !v)}
            className="rounded-lg p-2 text-white hover:bg-sky-600 md:hidden"
            aria-label="Toggle menu"
          >
            {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenu && (
          <div className="border-t border-sky-500/60 bg-sky-700 px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenu(false)}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${
                      isActive
                        ? "bg-yellow-400 text-slate-900"
                        : "text-sky-50 hover:bg-sky-600"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
              <div className="mt-2 flex items-center justify-between border-t border-sky-500/50 pt-2">
                <span className="text-xs font-semibold text-sky-100">
                  Peran: {username}
                </span>
                {role === "public" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenu(false);
                      setAuthOpen(true);
                    }}
                    className="rounded-lg bg-yellow-400 px-3 py-1.5 text-xs font-bold text-slate-900"
                  >
                    Masuk ASN / Admin
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-lg bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Keluar
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(s) => {
          setRole(s.role);
          setUsername(s.username);
          onSessionChange?.(s);
        }}
      />
    </>
  );
}

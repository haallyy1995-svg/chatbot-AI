# Panduan Deployment Vercel — Hallo Sobatku

## Karakteristik Kompatibilitas Vercel
- **Tanpa Database Eksternal & Tanpa SQLite:** Seluruh pengetahuan aktif dibundel dari `src/generated/kb-index.json`.
- **Tanpa Penulisan Disk Runtime:** Tidak ada endpoint yang menulis permanen ke filesystem atau bergantung pada `/tmp`.
- **Node.js Runtime:** Seluruh Route Handlers (`/api/*`) menetapkan `export const runtime = "nodejs"`.
- **Proteksi Sumber Internal:** `next.config.ts` mengecualikan `knowledge-base/internal/**/*` dan `scripts/**/*` dari *output file tracing* serverless function.

## Langkah Deployment

1. **Siapkan Indeks Lokal Sebelum Push:**
   Pastikan `GEMINI_API_KEY` sudah diset di `.env.local`, lalu jalankan:
   ```bash
   npm run kb:validate
   npm run kb:build
   ```
   Pastikan `src/generated/kb-index.json` berstatus `embeddingStatus: "ready"` dan commit ke repository Git Anda.

2. **Hubungkan Repository ke Vercel:**
   - Buka dashboard Vercel &rarr; **Add New Project** &rarr; pilih repository Git ini.
   - Framework Preset akan terdeteksi otomatis sebagai **Next.js**.

3. **Konfigurasi Environment Variables di Vercel:**
   Tambahkan variabel berikut di **Project Settings &rarr; Environment Variables**:
   - `GEMINI_API_KEY` *(wajib)*
   - `SESSION_SECRET` *(wajib, minimal 32 karakter acak)*
   - `ADMIN_USERNAME` &amp; `ADMIN_PASSWORD` *(wajib untuk akses `/knowledge` dan `/processing`)*
   - `ASN_ACCESS_CODE` *(wajib untuk mengaktifkan Mode Internal ASN)*
   - `GEMINI_CHAT_MODEL` *(opsional, default `gemini-2.5-flash`)*
   - `GEMINI_EMBEDDING_MODEL` *(opsional, default `gemini-embedding-001`)*
   - `GEMINI_EMBEDDING_DIMENSIONS` *(opsional, default `768`)*
   - `PUBLIC_ONLY_DEPLOYMENT` *(set `true` jika Anda membuat deployment khusus portal publik sehingga chunk `INTERNAL` tidak dimuat ke runtime sama sekali)*

4. **Deploy & Verifikasi:**
   - Klik **Deploy**.
   - Verifikasi endpoint `/api/health` mengembalikan `status: "ok"`.
   - Uji Mode Publik dan Mode Internal pada URL produksi Vercel.
   - Untuk setiap pembaruan dokumen di masa depan, perbarui `knowledge-base/` secara lokal, jalankan `npm run kb:build`, commit ke Git, dan biarkan Vercel melakukan redeploy otomatis.

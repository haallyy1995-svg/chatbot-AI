# Panduan Instalasi Lokal — Hallo Sobatku

## Prasyarat
- Node.js versi 20 LTS atau lebih baru (diuji pada Node.js v26)
- npm
- Kunci API Google Gemini (`GEMINI_API_KEY`)
- *(Opsional untuk PDF hasil scan)* Tool `pdftoppm` (Poppler) untuk rasterisasi halaman PDF sebelum OCR offline `tesseract.js`.

## Langkah Instalasi

1. **Instal dependensi proyek:**
   ```bash
   npm install
   ```

2. **Konfigurasi environment variable:**
   Salin `.env.example` menjadi `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   Isi nilai yang wajib pada `.env.local`:
   - `GEMINI_API_KEY`: API key Gemini dari Google AI Studio.
   - `SESSION_SECRET`: String acak minimal 32 karakter untuk menandatangani cookie sesi HMAC.
   - `ADMIN_USERNAME` dan `ADMIN_PASSWORD`: Kredensial login Administrator Knowledge Base.
   - `ASN_ACCESS_CODE`: Kode akses bagi ASN untuk mengaktifkan Mode Internal pada Chatbot.

3. **Validasi & bangun indeks Knowledge Base:**
   ```bash
   npm run kb:validate
   npm run kb:build
   ```
   *Catatan: Jika Anda hanya ingin memverifikasi struktur aplikasi sebelum memiliki `GEMINI_API_KEY`, jalankan `npm run kb:build -- --allow-unembedded` (fitur chat RAG memerlukan vektor embedding aktif dari `GEMINI_API_KEY`).*

4. **Verifikasi kode & jalankan server pengembangan:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   npm run dev
   ```
   Buka `http://localhost:3000` di browser.

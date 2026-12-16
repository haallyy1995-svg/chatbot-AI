# Hallo Sobatku — Smart Assistant ASN & Pelayanan Publik

**Hallo Sobatku** adalah aplikasi web full-stack berbasis **Next.js App Router**, **TypeScript**, **Tailwind CSS**, dan **Google Gemini (`@google/genai`)** yang membantu pekerjaan Aparatur Sipil Negara (ASN) serta menyediakan informasi pelayanan publik menggunakan arsitektur **File-Based Knowledge Base** (JSON + Markdown/dokumen sumber + Gemini Embedding) tanpa database eksternal.

## Arsitektur Utama

1. **Chat Engine (`lib/ai/chat-engine.ts`)**: Memvalidasi pertanyaan, memverifikasi hak akses mode (`PUBLIC` / `INTERNAL`), membuat embedding pertanyaan, mengambil maksimal 5 chunk terbaik, mengirim konteks dalam tag `<dokumen_sumber>` yang diisolasi dari instruksi sistem, dan mengembalikan jawaban beserta sitasi sumber.
2. **Knowledge Engine (`lib/kb/knowledge-engine.ts`)**: Memuat indeks `src/generated/kb-index.json` di memori server, melakukan perhitungan *cosine similarity* di TypeScript, menyaring status `Published` dan hak akses `PUBLIC`/`INTERNAL`, serta menyediakan daftar/detail dokumen untuk admin.
3. **Knowledge Management (`app/knowledge`, `app/knowledge/[id]`, `app/processing`)**: Dashboard terproteksi role `admin` untuk memantau metadata, versi, status dokumen, jumlah chunks, status OCR, dan laporan kegagalan pemrosesan.
4. **Gemini Engine (`lib/ai/gemini-client.ts`, `lib/ai/embedding-service.ts`, `lib/ai/system-prompt.ts`)**: Mengelola client `@google/genai`, embedding `gemini-embedding-001` (768 dimensi), model generasi jawaban, dan penanganan kesalahan API.

## Struktur Folder

```text
hallo-sobatku/
├── app/
│   ├── api/
│   │   ├── auth/session/route.ts
│   │   ├── chat/route.ts
│   │   ├── health/route.ts
│   │   └── kb/
│   │       ├── documents/route.ts
│   │       ├── documents/[id]/route.ts
│   │       └── status/route.ts
│   ├── knowledge/
│   │   ├── page.tsx
│   │   └── [id]/page.tsx
│   ├── processing/page.tsx
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
├── docs/
│   ├── PANDUAN_INSTALASI.md
│   ├── PANDUAN_PENGELOLAAN_DOKUMEN.md
│   └── PANDUAN_DEPLOYMENT_VERCEL.md
├── knowledge-base/
│   ├── manifest.json
│   ├── internal/{sop,regulasi,administrasi,template}/
│   └── public/{pelayanan,regulasi,faq}/
├── lib/
│   ├── ai/
│   ├── kb/
│   ├── security/
│   └── config.ts
├── scripts/
│   ├── extract-documents.ts
│   ├── build-knowledge-base.ts
│   ├── validate-knowledge-base.ts
│   └── manifest-schema.ts
├── src/generated/
│   └── kb-index.json
├── tests/
│   └── rag-and-security.test.ts
├── types/
├── .env.example
├── next.config.ts
├── package.json
├── tsconfig.json
└── vercel.json
```

## Keamanan & Batasan Teknis

- **Tanpa Database Eksternal:** Tidak menggunakan Supabase, Firebase, MongoDB, PostgreSQL, SQLite, atau Pinecone.
- **Kerahasiaan API Key:** `GEMINI_API_KEY` dan kredensial sesi hanya dibaca di server; tidak ada `NEXT_PUBLIC_` untuk rahasia.
- **Filter Akses Server-Side:** Seluruh pemeriksaan role (`public`, `asn`, `admin`) dan penyaringan dokumen `Published` dijalankan di server. Dokumen `INTERNAL` tidak pernah dikirim ke mode `PUBLIC`.
- **Stateless Vercel:** Tidak ada fitur unggah dokumen palsu pada runtime. Pembaruan Knowledge Base dilakukan melalui proses build indeks lokal, commit ke Git, lalu redeploy di Vercel.
- **Catatan Rate Limiting:** Karena berjalan tanpa database eksternal/Redis, rate limiter in-memory di `lib/security/rate-limit.ts` berlaku per-instance serverless function.

## Dokumentasi Lengkap

- [Panduan Instalasi](docs/PANDUAN_INSTALASI.md)
- [Panduan Pengelolaan Dokumen](docs/PANDUAN_PENGELOLAAN_DOKUMEN.md)
- [Panduan Deployment Vercel](docs/PANDUAN_DEPLOYMENT_VERCEL.md)

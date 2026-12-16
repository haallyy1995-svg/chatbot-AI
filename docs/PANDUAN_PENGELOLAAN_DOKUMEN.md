# Panduan Pengelolaan Dokumen Knowledge Base

Seluruh sumber pengetahuan dikelola secara terstruktur di folder `knowledge-base/` dan didaftarkan pada `knowledge-base/manifest.json`.

## Struktur Direktori Sumber
- `knowledge-base/public/{pelayanan,regulasi,faq}/`: Dokumen yang boleh diakses pada **Mode Publik** maupun **Mode Internal**.
- `knowledge-base/internal/{sop,regulasi,administrasi,template}/`: Dokumen kedinasan yang **hanya** boleh diakses oleh **ASN/Admin** terautentikasi pada **Mode Internal**.

## Format yang Didukung
- Markdown (`.md`) — mendukung penanda halaman opsional `<!-- page: N -->` dan heading `#`/`##`/`Pasal`/`Bagian`.
- Teks polos (`.txt`)
- PDF (`.pdf`) — mengekstrak teks per halaman dan menjaga nomor halaman.
- Word (`.docx`)
- Excel (`.xlsx`) — mengekstrak setiap sheet sebagai bagian terpisah.

## OCR Offline untuk PDF Hasil Scan
Apabila dokumen PDF berupa hasil scan (teks terekstrak < 40 karakter atau properti `requiresOcr: true` pada `manifest.json`), skrip pemrosesan akan:
1. Mencari file pendamping `<namafile>.pdf.ocr.txt` di lokasi yang sama jika Anda telah menjalankan OCR offline sebelumnya, **atau**
2. Merender halaman PDF dengan `pdftoppm` dan mengekstraknya secara offline menggunakan `tesseract.js` (`ind+eng`).

Jika `pdftoppm` belum tersedia pada mesin lokal Anda, skrip akan melaporkan kegagalan dokumen tersebut secara transparan dan meminta penyediaan tool rasterisasi atau file `.ocr.txt`.

## Menambah atau Memperbarui Versi Dokumen
1. Letakkan file dokumen baru di subfolder `public/` atau `internal/` yang sesuai.
2. Tambahkan atau perbarui entri pada `knowledge-base/manifest.json` dengan seluruh metadata wajib (`documentId`, `documentName`, `category`, `accessMode`, `documentNumber`, `version`, `effectiveDate`, `status`, `unitKerja`, `filePath`, `format`).
3. Untuk mengganti versi lama, ubah `status` dokumen lama menjadi `"Archived"` dan daftarkan versi baru dengan `status: "Published"`. Hanya dokumen berstatus `Published` yang akan dimasukkan ke vektor pencarian RAG.
4. Jalankan:
   ```bash
   npm run kb:validate
   npm run kb:extract
   npm run kb:build
   ```
5. Periksa hasil pada halaman `/knowledge` dan `/processing` (login sebagai Admin), lalu commit perubahan beserta `src/generated/kb-index.json` ke Git.

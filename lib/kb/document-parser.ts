import fs from "fs/promises";
import { execFile } from "child_process";
import os from "os";
import path from "path";
import { promisify } from "util";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import type {
  ExtractedDocument,
  ExtractedSection,
  ManifestDocument,
} from "@/types/knowledge";

const execFileAsync = promisify(execFile);

export function cleanDocumentText(input: string): string {
  return input
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function detectSectionTitle(line: string, fallback: string): string {
  const trimmed = line.trim();
  if (/^#{1,4}\s+/.test(trimmed)) {
    return trimmed.replace(/^#{1,4}\s+/, "").trim();
  }
  if (/^(BAB\s+[IVXLCDM]+|Pasal\s+\d+[A-Z]?|Bagian\s+\S+|Pertanyaan\s+\d+)/i.test(trimmed)) {
    return trimmed.slice(0, 120);
  }
  return fallback;
}

function parseStructuredLines(
  text: string,
  defaultPage = 1,
  initialSection = "Umum"
): ExtractedSection[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const sections: ExtractedSection[] = [];

  let currentPage = defaultPage;
  let currentSection = initialSection;
  let buffer: string[] = [];

  const flush = () => {
    const cleaned = cleanDocumentText(buffer.join("\n"));
    if (cleaned.length > 0) {
      sections.push({
        pageNumber: currentPage,
        sectionOrArticle: currentSection,
        text: cleaned,
      });
    }
    buffer = [];
  };

  for (const rawLine of lines) {
    const pageMatch = rawLine.match(/<!--\s*page:\s*(\d+)\s*-->/i);
    if (pageMatch) {
      flush();
      currentPage = Number.parseInt(pageMatch[1], 10) || currentPage;
      continue;
    }

    const trimmed = rawLine.trim();
    const isHeading =
      /^#{1,4}\s+/.test(trimmed) ||
      /^(BAB\s+[IVXLCDM]+|Pasal\s+\d+[A-Z]?|Bagian\s+[IVXLCDM\d]+|Pertanyaan\s+\d+)\b/i.test(
        trimmed
      );

    if (isHeading) {
      flush();
      currentSection = detectSectionTitle(trimmed, currentSection);
      buffer.push(trimmed);
    } else {
      buffer.push(rawLine);
    }
  }

  flush();
  return sections;
}

/**
 * Proses OCR offline untuk PDF hasil scan:
 * 1. Mengecek file pendamping hasil OCR offline (<nama>.ocr.txt) jika sudah dibuat.
 * 2. Jika belum ada, mencoba merender halaman PDF ke PNG dengan `pdftoppm` (Poppler)
 *    lalu menjalankan OCR offline menggunakan `tesseract.js`.
 */
async function tryOfflineOcrForPdf(
  absoluteFilePath: string
): Promise<{ sections: ExtractedSection[]; note: string }> {
  const sidecarPath = `${absoluteFilePath}.ocr.txt`;
  try {
    const sidecarText = await fs.readFile(sidecarPath, "utf8");
    const cleaned = cleanDocumentText(sidecarText);
    if (cleaned.length > 0) {
      return {
        sections: parseStructuredLines(cleaned, 1, "Hasil OCR Offline"),
        note: `Menggunakan teks OCR offline dari file pendamping ${path.basename(sidecarPath)}`,
      };
    }
  } catch {
    // Tidak ada file sidecar; lanjut mencoba rasterisasi + tesseract.js
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sobatku-ocr-"));
  try {
    const prefix = path.join(tempDir, "page");
    await execFileAsync("pdftoppm", ["-png", "-r", "200", absoluteFilePath, prefix]);

    const files = (await fs.readdir(tempDir))
      .filter((f) => f.endsWith(".png"))
      .sort();

    if (files.length === 0) {
      throw new Error("pdftoppm tidak menghasilkan gambar halaman.");
    }

    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("ind+eng");
    const sections: ExtractedSection[] = [];

    try {
      for (let idx = 0; idx < files.length; idx++) {
        const imgPath = path.join(tempDir, files[idx]);
        const result = await worker.recognize(imgPath);
        const pageSections = parseStructuredLines(
          result.data.text,
          idx + 1,
          `Halaman ${idx + 1} (OCR)`
        );
        sections.push(...pageSections);
      }
    } finally {
      await worker.terminate();
    }

    if (sections.length === 0) {
      throw new Error("OCR tidak mendeteksi teks yang dapat dibaca pada PDF.");
    }

    return {
      sections,
      note: `OCR offline berhasil pada ${files.length} halaman PDF via pdftoppm + tesseract.js.`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `PDF terdeteksi sebagai hasil scan/minim teks dan OCR offline gagal (${message}). ` +
        `Sediakan tool 'pdftoppm' + data bahasa Tesseract atau file pendamping '${path.basename(sidecarPath)}'.`
    );
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

async function parsePdf(
  absoluteFilePath: string,
  requiresOcr?: boolean
): Promise<{ sections: ExtractedSection[]; ocrUsed: boolean; ocrNote?: string }> {
  const buffer = await fs.readFile(absoluteFilePath);
  const pdfParseModule = await import("pdf-parse");
  const pdfParse = pdfParseModule.default;

  const pages: string[] = [];
  const data = await pdfParse(buffer, {
    pagerender: async (pageData: {
      getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
    }) => {
      const textContent = await pageData.getTextContent();
      const pageText = textContent.items
        .map((item: { str?: string }) =>
          typeof item.str === "string" ? item.str : ""
        )
        .join(" ");
      pages.push(pageText);
      return pageText;
    },
  });

  const combinedLength = cleanDocumentText(data.text || "").length;
  const shouldOcr = Boolean(requiresOcr) || combinedLength < 40;

  if (shouldOcr) {
    const ocrResult = await tryOfflineOcrForPdf(absoluteFilePath);
    return {
      sections: ocrResult.sections,
      ocrUsed: true,
      ocrNote: ocrResult.note,
    };
  }

  const sections: ExtractedSection[] = [];
  if (pages.length > 0) {
    pages.forEach((pageText, index) => {
      sections.push(
        ...parseStructuredLines(pageText, index + 1, `Halaman ${index + 1}`)
      );
    });
  } else {
    sections.push(...parseStructuredLines(data.text, 1, "Isi PDF"));
  }

  return { sections, ocrUsed: false };
}

async function parseDocx(absoluteFilePath: string): Promise<ExtractedSection[]> {
  const buffer = await fs.readFile(absoluteFilePath);
  const result = await mammoth.extractRawText({ buffer });
  return parseStructuredLines(result.value, 1, "Isi Dokumen DOCX");
}

async function parseXlsx(absoluteFilePath: string): Promise<ExtractedSection[]> {
  const buffer = await fs.readFile(absoluteFilePath);
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const sections: ExtractedSection[] = [];

  workbook.SheetNames.forEach((sheetName, idx) => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;
    const csvText = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    const cleaned = cleanDocumentText(csvText);
    if (cleaned.length > 0) {
      sections.push({
        pageNumber: idx + 1,
        sectionOrArticle: `Sheet: ${sheetName}`,
        text: cleaned,
      });
    }
  });

  return sections;
}

async function parsePlainOrMarkdown(
  absoluteFilePath: string
): Promise<ExtractedSection[]> {
  const raw = await fs.readFile(absoluteFilePath, "utf8");
  return parseStructuredLines(raw, 1, "Umum");
}

export async function extractDocumentFromManifest(
  doc: ManifestDocument,
  projectRoot: string
): Promise<ExtractedDocument> {
  const resolvedPath = path.resolve(projectRoot, doc.filePath);

  let sections: ExtractedSection[] = [];
  let ocrUsed = false;
  let ocrNote: string | undefined;

  switch (doc.format) {
    case "pdf": {
      const pdfRes = await parsePdf(resolvedPath, doc.requiresOcr);
      sections = pdfRes.sections;
      ocrUsed = pdfRes.ocrUsed;
      ocrNote = pdfRes.ocrNote;
      break;
    }
    case "docx":
      sections = await parseDocx(resolvedPath);
      break;
    case "xlsx":
      sections = await parseXlsx(resolvedPath);
      break;
    case "txt":
    case "markdown":
      sections = await parsePlainOrMarkdown(resolvedPath);
      break;
    default:
      throw new Error(`Format dokumen tidak didukung: ${String(doc.format)}`);
  }

  const rawTextLength = sections.reduce((acc, s) => acc + s.text.length, 0);
  if (rawTextLength === 0) {
    throw new Error("Dokumen tidak menghasilkan teks setelah ekstraksi.");
  }

  return {
    metadata: doc,
    sections,
    rawTextLength,
    ocrUsed,
    ocrNote,
    extractedAt: new Date().toISOString(),
  };
}

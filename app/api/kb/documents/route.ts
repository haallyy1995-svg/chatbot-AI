import { NextRequest, NextResponse } from "next/server";
import {
  DocumentValidationError,
  addAndIndexDocument,
} from "@/lib/kb/document-manager";
import { listDocumentsForAdmin } from "@/lib/kb/knowledge-engine";
import { canAccessKnowledgeManagement } from "@/lib/security/access-control";
import { getRoleFromRequest, getSessionFromRequest } from "@/lib/security/auth";
import { UploadDocumentMetaSchema } from "@/lib/security/validation";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const role = getRoleFromRequest(req);
  if (!canAccessKnowledgeManagement(role)) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak: Dashboard Knowledge Base hanya tersedia untuk Administrator.",
      },
      { status: role === "public" ? 401 : 403 }
    );
  }

  const documents = listDocumentsForAdmin().map(
    ({ filePath: _filePath, ...publicMeta }) => {
      void _filePath;
      return publicMeta;
    }
  );

  return NextResponse.json({
    total: documents.length,
    documents,
  });
}

export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  const role = session?.role ?? "public";
  if (!session || !canAccessKnowledgeManagement(role)) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak: Hanya Administrator yang dapat menambahkan dokumen ke Knowledge Base.",
      },
      { status: role === "public" ? 401 : 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Permintaan harus berupa multipart/form-data yang valid." },
      { status: 400 }
    );
  }

  const fileEntry = formData.get("file");
  if (!fileEntry || !(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "File dokumen wajib dipilih untuk diunggah." },
      { status: 400 }
    );
  }

  const rawMeta = {
    documentName: String(formData.get("documentName") ?? ""),
    category: String(formData.get("category") ?? ""),
    description: String(formData.get("description") ?? ""),
    accessMode: String(formData.get("accessMode") ?? "PUBLIC"),
    documentNumber: formData.get("documentNumber")
      ? String(formData.get("documentNumber"))
      : undefined,
    version: String(formData.get("version") || "1.0"),
    effectiveDate: formData.get("effectiveDate")
      ? String(formData.get("effectiveDate"))
      : undefined,
    status: String(formData.get("status") || "Published"),
    unitKerja: String(formData.get("unitKerja") || "Administrator"),
    requiresOcr: formData.get("requiresOcr") === "true",
  };

  const parsedMeta = UploadDocumentMetaSchema.safeParse(rawMeta);
  if (!parsedMeta.success) {
    return NextResponse.json(
      {
        error: parsedMeta.error.issues[0]?.message || "Metadata dokumen tidak valid.",
        details: parsedMeta.error.issues.map((i) => i.message),
      },
      { status: 400 }
    );
  }

  try {
    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await addAndIndexDocument({
      fileName: fileEntry.name,
      buffer,
      documentName: parsedMeta.data.documentName,
      category: parsedMeta.data.category,
      description: parsedMeta.data.description,
      accessMode: parsedMeta.data.accessMode,
      documentNumber: parsedMeta.data.documentNumber,
      version: parsedMeta.data.version,
      effectiveDate: parsedMeta.data.effectiveDate,
      status: parsedMeta.data.status,
      unitKerja: parsedMeta.data.unitKerja,
      requiresOcr: parsedMeta.data.requiresOcr,
      uploadedBy: session.username,
    });

    const { filePath: _filePath, ...safeDoc } = result.document;
    void _filePath;

    return NextResponse.json(
      {
        document: safeDoc,
        indexed: result.indexed,
        errorMessage: result.errorMessage,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof DocumentValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    const message =
      error instanceof Error ? error.message : "Gagal menyimpan dokumen.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

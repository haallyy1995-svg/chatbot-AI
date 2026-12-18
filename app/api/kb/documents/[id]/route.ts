import { NextRequest, NextResponse } from "next/server";
import {
  DocumentValidationError,
  deleteDocumentById,
} from "@/lib/kb/document-manager";
import { getDocumentDetailForAdmin } from "@/lib/kb/knowledge-engine";
import { canAccessKnowledgeManagement } from "@/lib/security/access-control";
import { getRoleFromRequest, getSessionFromRequest } from "@/lib/security/auth";
import { DocumentIdParamSchema } from "@/lib/security/validation";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const role = getRoleFromRequest(req);
  if (!canAccessKnowledgeManagement(role)) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak: Detail dokumen Knowledge Base hanya tersedia untuk Administrator.",
      },
      { status: role === "public" ? 401 : 403 }
    );
  }

  const { id } = await context.params;
  const parsedId = DocumentIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Format ID dokumen tidak valid." },
      { status: 400 }
    );
  }

  const detail = getDocumentDetailForAdmin(parsedId.data);
  if (!detail) {
    return NextResponse.json(
      { error: "Dokumen tidak ditemukan dalam indeks." },
      { status: 404 }
    );
  }

  const { filePath: _filePath, ...safeDoc } = detail.document;
  void _filePath;

  return NextResponse.json({
    document: safeDoc,
    chunks: detail.chunks,
  });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(req);
  const role = session?.role ?? "public";
  if (!session || !canAccessKnowledgeManagement(role)) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak: Hanya Administrator yang dapat menghapus dokumen Knowledge Base.",
      },
      { status: role === "public" ? 401 : 403 }
    );
  }

  const { id } = await context.params;
  const parsedId = DocumentIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Format ID dokumen tidak valid." },
      { status: 400 }
    );
  }

  try {
    const result = await deleteDocumentById(parsedId.data, session.username);
    return NextResponse.json({
      deleted: true,
      ...result,
    });
  } catch (error) {
    if (error instanceof DocumentValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    const message =
      error instanceof Error ? error.message : "Gagal menghapus dokumen.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

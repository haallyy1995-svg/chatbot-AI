import { NextRequest, NextResponse } from "next/server";
import { getDocumentDetailForAdmin } from "@/lib/kb/knowledge-engine";
import { canAccessKnowledgeManagement } from "@/lib/security/access-control";
import { getRoleFromRequest } from "@/lib/security/auth";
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

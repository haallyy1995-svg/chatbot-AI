import { NextRequest, NextResponse } from "next/server";
import {
  DocumentValidationError,
  reprocessDocumentById,
} from "@/lib/kb/document-manager";
import { canAccessKnowledgeManagement } from "@/lib/security/access-control";
import { getSessionFromRequest } from "@/lib/security/auth";
import { DocumentIdParamSchema } from "@/lib/security/validation";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(req);
  const role = session?.role ?? "public";
  if (!session || !canAccessKnowledgeManagement(role)) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak: Hanya Administrator yang dapat memproses ulang dokumen.",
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
    const result = await reprocessDocumentById(parsedId.data, session.username);
    const { filePath: _filePath, ...safeDoc } = result.document;
    void _filePath;

    return NextResponse.json({
      document: safeDoc,
      indexed: result.indexed,
      errorMessage: result.errorMessage,
    });
  } catch (error) {
    if (error instanceof DocumentValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    const message =
      error instanceof Error ? error.message : "Gagal memproses ulang dokumen.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

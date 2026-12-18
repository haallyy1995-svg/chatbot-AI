import { NextRequest, NextResponse } from "next/server";
import {
  DocumentValidationError,
  getDocumentFileForDownload,
} from "@/lib/kb/document-manager";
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
          "Akses ditolak: Unduh dokumen hanya tersedia untuk Administrator.",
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
    const { buffer, fileName, mimeType } = await getDocumentFileForDownload(
      parsedId.data
    );
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `attachment; filename="${fileName.replace(/"/g, "")}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch (error) {
    if (error instanceof DocumentValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "File dokumen tidak ditemukan di penyimpanan." },
      { status: 404 }
    );
  }
}

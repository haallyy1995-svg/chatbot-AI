import { NextRequest, NextResponse } from "next/server";
import { listDocumentsForAdmin } from "@/lib/kb/knowledge-engine";
import { canAccessKnowledgeManagement } from "@/lib/security/access-control";
import { getRoleFromRequest } from "@/lib/security/auth";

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

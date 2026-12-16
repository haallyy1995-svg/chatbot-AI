import { NextRequest, NextResponse } from "next/server";
import { getKnowledgeIndex } from "@/lib/kb/knowledge-engine";
import { canAccessKnowledgeManagement } from "@/lib/security/access-control";
import { getRoleFromRequest } from "@/lib/security/auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const role = getRoleFromRequest(req);
  if (!canAccessKnowledgeManagement(role)) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak: Status pemrosesan Knowledge Base hanya tersedia untuk Administrator.",
      },
      { status: role === "public" ? 401 : 403 }
    );
  }

  const index = getKnowledgeIndex();

  return NextResponse.json({
    schemaVersion: index.schemaVersion,
    generatedAt: index.generatedAt,
    embeddingModel: index.embeddingModel,
    embeddingDimensions: index.embeddingDimensions,
    embeddingStatus: index.embeddingStatus,
    chunkTargetTokens: index.chunkTargetTokens,
    chunkOverlapTokens: index.chunkOverlapTokens,
    totalDocuments: index.totalDocuments,
    publishedDocuments: index.publishedDocuments,
    inactiveDocuments: index.inactiveDocuments,
    totalChunks: index.totalChunks,
    failedDocuments: index.failedDocuments,
    documents: index.documents.map(({ filePath: _filePath, ...safe }) => {
      void _filePath;
      return safe;
    }),
  });
}

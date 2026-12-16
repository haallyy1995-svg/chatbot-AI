import { NextResponse } from "next/server";
import { getKnowledgeIndex } from "@/lib/kb/knowledge-engine";

export const runtime = "nodejs";

export async function GET() {
  const index = getKnowledgeIndex();
  const publicDocsCount = index.documents.filter(
    (d) => d.accessMode === "PUBLIC" && d.status === "Published"
  ).length;

  return NextResponse.json({
    status: "ok",
    app: "Hallo Sobatku",
    runtime: "nodejs",
    embeddingModel: index.embeddingModel,
    embeddingStatus: index.embeddingStatus,
    publicPublishedDocuments: publicDocsCount,
    generatedAt: index.generatedAt,
  });
}

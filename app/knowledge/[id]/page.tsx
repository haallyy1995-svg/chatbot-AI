import { DocumentDetailView } from "@/components/DocumentDetailView";

export default async function KnowledgeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DocumentDetailView documentId={id} />;
}

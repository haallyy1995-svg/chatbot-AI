export type AccessMode = "PUBLIC" | "INTERNAL";

export type DocumentStatus = "Published" | "Draft" | "Archived";

export type SupportedFormat = "pdf" | "docx" | "xlsx" | "txt" | "markdown";

export interface ManifestDocument {
  documentId: string;
  documentName: string;
  category: string;
  description?: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  unitKerja: string;
  filePath: string;
  format: SupportedFormat;
  requiresOcr?: boolean;
  fileSize?: number;
  fileHash?: string;
  uploadedAt?: string;
  uploadedBy?: string;
}

export interface KnowledgeManifest {
  schemaVersion: string;
  updatedAt: string;
  documents: ManifestDocument[];
}

export interface ExtractedSection {
  pageNumber: number;
  sectionOrArticle: string;
  text: string;
}

export interface ExtractedDocument {
  metadata: ManifestDocument;
  sections: ExtractedSection[];
  rawTextLength: number;
  ocrUsed: boolean;
  ocrNote?: string;
  extractedAt: string;
}

export interface KnowledgeChunk {
  id: string;
  documentId: string;
  documentName: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  unitKerja: string;
  pageNumber: number;
  sectionOrArticle: string;
  chunkIndex: number;
  tokenEstimate: number;
  content: string;
  embedding: number[];
}

export type ProcessingStatus =
  | "waiting"
  | "processing"
  | "indexed"
  | "skipped_inactive"
  | "failed";

export interface KnowledgeDocumentSummary extends ManifestDocument {
  chunkCount: number;
  updatedAt: string;
  processingStatus: ProcessingStatus;
  kbSynced?: boolean;
  errorMessage?: string;
  ocrUsed: boolean;
  ocrNote?: string;
}

export interface FailedDocumentReport {
  documentId: string;
  documentName: string;
  filePath: string;
  reason: string;
}

export type IndexEmbeddingStatus =
  | "ready"
  | "partial"
  | "not_generated_missing_api_key";

export interface KnowledgeIndex {
  schemaVersion: string;
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  embeddingStatus: IndexEmbeddingStatus;
  chunkTargetTokens: number;
  chunkOverlapTokens: number;
  totalDocuments: number;
  publishedDocuments: number;
  inactiveDocuments: number;
  totalChunks: number;
  failedDocuments: FailedDocumentReport[];
  documents: KnowledgeDocumentSummary[];
  chunks: KnowledgeChunk[];
}

import type { AccessMode } from "./knowledge";

export type UserRole = "public" | "asn" | "admin";

export type ChatMode = AccessMode;

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequestBody {
  question: string;
  mode: ChatMode;
  history?: ChatHistoryItem[];
}

export interface SourceReference {
  chunkId: string;
  documentId: string;
  documentName: string;
  documentNumber: string;
  category: string;
  accessMode: AccessMode;
  version: string;
  effectiveDate: string;
  unitKerja: string;
  pageNumber: number;
  sectionOrArticle: string;
  similarityScore: number;
  excerpt: string;
}

export interface ChatResponsePayload {
  answer: string;
  mode: ChatMode;
  sources: SourceReference[];
  model: string;
  retrievalCount: number;
  noSourceFound: boolean;
}

export interface AuthSession {
  role: UserRole;
  username: string;
  issuedAt: number;
  expiresAt: number;
}

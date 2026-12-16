import type { ChatMode, UserRole } from "@/types/chat";
import type { AccessMode, DocumentStatus } from "@/types/knowledge";

export function canUseChatMode(role: UserRole, mode: ChatMode): boolean {
  if (mode === "PUBLIC") {
    return true;
  }
  // Mode INTERNAL hanya boleh diakses oleh ASN atau Admin terautentikasi
  return role === "asn" || role === "admin";
}

export function canAccessKnowledgeManagement(role: UserRole): boolean {
  return role === "admin";
}

export function isChunkEligibleForRag(params: {
  chunkAccessMode: AccessMode;
  chunkStatus: DocumentStatus;
  requestedMode: ChatMode;
  role: UserRole;
}): boolean {
  const { chunkAccessMode, chunkStatus, requestedMode, role } = params;

  // Aturan wajib: Hanya dokumen Published yang boleh digunakan
  if (chunkStatus !== "Published") {
    return false;
  }

  // Aturan wajib: Jangan pernah mengirim dokumen INTERNAL ke mode PUBLIC
  if (requestedMode === "PUBLIC") {
    return chunkAccessMode === "PUBLIC";
  }

  // Mode INTERNAL: pengguna harus berhak (asn/admin), dapat mengakses INTERNAL & PUBLIC
  if (!canUseChatMode(role, "INTERNAL")) {
    return false;
  }

  return chunkAccessMode === "INTERNAL" || chunkAccessMode === "PUBLIC";
}

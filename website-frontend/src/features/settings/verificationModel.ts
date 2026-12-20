import { verificationApi } from "@/marketplace/api/verificationApi";
import { getSessionGeneration } from "@/marketplace/api/axiosClient";
import { result } from "./api";

export const documentTypes = {
  CCCD: "IDENTITY_CARD",
  PASSPORT: "IDENTITY_CARD",
  DKKD: "BUSINESS_LICENSE",
  MST: "TAX_CODE",
  CERT: "PROFESSIONAL_CERT",
} as const;

export type Verification = {
  providerVerificationId: string;
  verificationStatus: "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED";
  documentType: string;
  submittedAt: string;
};
export type Document = { verificationDocumentId: string; originalName: string };
export const verificationKey = ["identity", "verifications"] as const;
export const documentsKey = (id: string) => ["identity", "documents", id] as const;
export const mimeTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export function validFiles(files: File[], uploaded = 0) {
  return files.length > 0 && uploaded + files.length <= 5 &&
    files.every(file => file.size > 0 && file.size <= 10 * 1024 * 1024 && mimeTypes.includes(file.type));
}

// A failed upload must never re-submit the application or re-upload the successful files.
export async function uploadFiles(id: string, files: File[], generation: string) {
  const failed: File[] = [];
  for (const file of files) {
    if (getSessionGeneration() !== generation) throw new Error("Session changed");
    try {
      result<Document>(await verificationApi.uploadDocument(id, file));
    } catch {
      failed.push(file);
    }
  }
  return failed;
}

export async function downloadFile(id: string, document: Document) {
  const blob = await verificationApi.downloadDocument(id, document.verificationDocumentId);
  if (!(blob instanceof Blob)) throw new Error("Invalid document");
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = document.originalName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

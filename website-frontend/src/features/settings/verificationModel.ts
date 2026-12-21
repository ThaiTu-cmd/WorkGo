import { verificationApi } from "@/marketplace/api/verificationApi";
import { getSessionGeneration } from "@/marketplace/api/axiosClient";
import { result } from "./api";
import { type FailedUpload, mimeTypes, uploadFilesWith, validFiles } from "./rules";

export { type FailedUpload, mimeTypes, validFiles };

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

export function uploadFiles(id: string, files: File[], generation: string): Promise<FailedUpload[]> {
  return uploadFilesWith(files, generation, getSessionGeneration,
    async file => result<Document>(await verificationApi.uploadDocument(id, file)));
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

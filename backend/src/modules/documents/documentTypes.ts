import type {
  DocumentProcessingStatus,
  DocumentVisibility,
  SupportedFileType,
} from "../../models/documentModel.js";
import type { UploadSessionStatus } from "../../models/uploadSessionModel.js";

export interface InitiateUploadInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  fileHeaderBase64?: string;
  title?: string;
  checksumSha256?: string;
  visibility?: DocumentVisibility;
  tags?: string[];
}

export interface PresignPartsInput {
  partNumbers: number[];
}

export interface UploadedPartInput {
  partNumber: number;
  etag: string;
  sizeBytes: number;
}

export interface RecordPartsInput {
  parts: UploadedPartInput[];
}

export interface CompleteUploadInput {
  parts?: UploadedPartInput[];
}

export type DocumentStatusFilter =
  | DocumentProcessingStatus
  | "ready"
  | "processing";

export interface ListDocumentsQuery {
  q?: string;
  type?: SupportedFileType;
  status?: DocumentStatusFilter;
  page: number;
  limit: number;
}

export interface InitiateUploadResponse {
  document: {
    id: string;
    title: string;
    originalName: string;
    fileType: SupportedFileType;
    sizeBytes: number;
    status: DocumentProcessingStatus;
    storageKey: string;
    createdAt: Date;
  };
  uploadSession: {
    id: string;
    uploadId: string;
    chunkSizeBytes: number;
    totalParts: number;
    expiresAt: Date;
  };
}

export interface UploadStatusResponse {
  documentId: string;
  uploadId: string;
  status: UploadSessionStatus;
  totalSizeBytes: number;
  uploadedBytes: number;
  chunkSizeBytes: number;
  totalParts: number;
  uploadedParts: Array<{
    partNumber: number;
    etag: string;
    sizeBytes: number;
  }>;
  missingPartNumbers: number[];
  expiresAt: Date;
}

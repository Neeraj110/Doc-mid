import { apiFetch } from "./client";
import type {
  DocStatus,
  DocType,
  DocumentFilters,
  DocumentItem,
  ProcessingStage,
} from "./types";

interface BackendDocumentRecord {
  _id?: string;
  id?: string;
  title?: string;
  originalName?: string;
  fileType: DocType;
  sizeBytes: number;
  status:
    | "pending"
    | "uploading"
    | "queued"
    | "extracting"
    | "chunking"
    | "embedding"
    | "indexed"
    | "failed";
  processingProgress?: number;
  chunkCount?: number;
  errorMessage?: string;
  createdAt: string;
}

interface InitiateUploadApiResponse {
  document: BackendDocumentRecord;
  uploadSession: {
    id: string;
    uploadId: string;
    chunkSizeBytes: number;
    totalParts: number;
    expiresAt: string;
  };
}

interface PresignPartsApiResponse {
  uploadId: string;
  parts: Array<{
    partNumber: number;
    url: string;
    expiresInSeconds: number;
  }>;
}

export interface UploadProgressInfo {
  fileName: string;
  progress: number;
}

const MAX_CONCURRENT_PARTS = 4;
const PRESIGN_BATCH_SIZE = 50;

function mapBackendStatus(raw: BackendDocumentRecord): {
  status: DocStatus;
  stage?: ProcessingStage;
} {
  switch (raw.status) {
    case "indexed":
      return { status: "ready" };
    case "failed":
      return { status: "failed" };
    case "pending":
    case "uploading":
      return { status: "uploaded" };
    case "queued":
      return { status: "processing", stage: "extracting" };
    case "extracting":
    case "chunking":
    case "embedding":
      return { status: "processing", stage: raw.status };
    default:
      return { status: "processing", stage: "extracting" };
  }
}

export function mapBackendDocument(raw: BackendDocumentRecord): DocumentItem {
  const mapped = mapBackendStatus(raw);
  return {
    id: raw._id || raw.id || "",
    name: raw.originalName || raw.title || "Untitled",
    type: raw.fileType,
    sizeBytes: raw.sizeBytes,
    status: mapped.status,
    stage: mapped.stage,
    progress: raw.processingProgress,
    chunkCount: raw.chunkCount,
    error: raw.errorMessage,
    createdAt: raw.createdAt,
  };
}

function resolveMimeType(file: File): string {
  if (file.type) return file.type.toLowerCase();
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (lower.endsWith(".csv")) return "text/csv";
  return "text/plain";
}

async function readLeadingHeaderBase64(file: File): Promise<string> {
  const slice = file.slice(0, 64);
  const buffer = await slice.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function uploadSingleFileMultipart(
  file: File,
  onProgress?: (fileName: string, percent: number) => void
): Promise<DocumentItem> {
  const mimeType = resolveMimeType(file);
  const fileHeaderBase64 = await readLeadingHeaderBase64(file);

  onProgress?.(file.name, 2);

  // 1. Initiate S3 multipart upload & reserve quota
  const initiated = await apiFetch<InitiateUploadApiResponse>(
    "/documents/upload/initiate",
    {
      method: "POST",
      body: JSON.stringify({
        fileName: file.name,
        mimeType,
        sizeBytes: file.size,
        fileHeaderBase64,
      }),
    }
  );

  const documentId = initiated.document._id || initiated.document.id || "";
  const { chunkSizeBytes, totalParts } = initiated.uploadSession;

  try {
    // 2. Request presigned S3 UploadPart URLs in batches
    const partNumbers = Array.from({ length: totalParts }, (_, idx) => idx + 1);
    const presignedUrls = new Map<number, string>();

    for (let i = 0; i < partNumbers.length; i += PRESIGN_BATCH_SIZE) {
      const batch = partNumbers.slice(i, i + PRESIGN_BATCH_SIZE);
      const presigned = await apiFetch<PresignPartsApiResponse>(
        `/documents/${encodeURIComponent(documentId)}/parts/presign`,
        {
          method: "POST",
          body: JSON.stringify({ partNumbers: batch }),
        }
      );
      for (const item of presigned.parts) {
        presignedUrls.set(item.partNumber, item.url);
      }
    }

    // 3. Upload file chunks directly to S3 with bounded concurrency
    const completedParts: Array<{
      partNumber: number;
      etag: string;
      sizeBytes: number;
    }> = [];
    let uploadedBytes = 0;
    let cursor = 0;

    async function uploadWorker() {
      while (cursor < partNumbers.length) {
        const partNumber = partNumbers[cursor];
        cursor += 1;

        const uploadUrl = presignedUrls.get(partNumber);
        if (!uploadUrl) {
          throw new Error(`Missing presigned URL for part ${partNumber}`);
        }

        const start = (partNumber - 1) * chunkSizeBytes;
        const end = Math.min(start + chunkSizeBytes, file.size);
        const chunkBlob = file.slice(start, end);

        const s3Res = await fetch(uploadUrl, {
          method: "PUT",
          body: chunkBlob,
        });

        if (!s3Res.ok) {
          throw new Error(
            `S3 upload failed on part ${partNumber} (${s3Res.status} ${s3Res.statusText}).`
          );
        }

        const etag = s3Res.headers.get("etag") || s3Res.headers.get("ETag");
        if (!etag) {
          throw new Error(
            "S3 response did not expose ETag header. Ensure S3 CORS ExposeHeaders includes ETag."
          );
        }

        completedParts.push({
          partNumber,
          etag,
          sizeBytes: chunkBlob.size,
        });

        uploadedBytes += chunkBlob.size;
        const pct = Math.min(95, Math.round((uploadedBytes / file.size) * 90) + 5);
        onProgress?.(file.name, pct);
      }
    }

    const workerCount = Math.min(MAX_CONCURRENT_PARTS, partNumbers.length);
    await Promise.all(Array.from({ length: workerCount }, () => uploadWorker()));

    completedParts.sort((a, b) => a.partNumber - b.partNumber);

    // 4. Record uploaded parts progress
    await apiFetch(
      `/documents/${encodeURIComponent(documentId)}/parts/complete`,
      {
        method: "POST",
        body: JSON.stringify({ parts: completedParts }),
      }
    );

    // 5. Complete multipart upload (triggers backend S3 verification + BullMQ queue)
    const completed = await apiFetch<{ document: BackendDocumentRecord }>(
      `/documents/${encodeURIComponent(documentId)}/complete`,
      {
        method: "POST",
        body: JSON.stringify({ parts: completedParts }),
      }
    );

    onProgress?.(file.name, 100);
    return mapBackendDocument(completed.document);
  } catch (error) {
    await apiFetch(`/documents/${encodeURIComponent(documentId)}/abort`, {
      method: "POST",
    }).catch(() => {});
    throw error;
  }
}

export async function getDocuments(
  filters?: DocumentFilters
): Promise<DocumentItem[]> {
  const params = new URLSearchParams();
  if (filters?.q?.trim()) params.set("q", filters.q.trim());
  if (filters?.type && filters.type !== "all") params.set("type", filters.type);
  if (filters?.status && filters.status !== "all") {
    params.set("status", filters.status);
  }

  const query = params.toString();
  const data = await apiFetch<{ documents: BackendDocumentRecord[] }>(
    `/documents${query ? `?${query}` : ""}`
  );

  return (data.documents ?? []).map(mapBackendDocument);
}

export async function uploadDocuments(
  files: File[],
  onProgress?: (fileName: string, percent: number) => void
): Promise<DocumentItem[]> {
  const results: DocumentItem[] = [];
  for (const file of files) {
    const item = await uploadSingleFileMultipart(file, onProgress);
    results.push(item);
  }
  return results;
}

export async function deleteDocument(id: string): Promise<void> {
  await apiFetch<null>(`/documents/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function retryDocument(id: string): Promise<DocumentItem> {
  const res = await apiFetch<{ document: BackendDocumentRecord }>(
    `/documents/${encodeURIComponent(id)}/retry`,
    {
      method: "POST",
    }
  );
  return mapBackendDocument(res.document);
}

export async function cancelDocument(id: string): Promise<void> {
  await apiFetch<{ document: BackendDocumentRecord }>(
    `/documents/${encodeURIComponent(id)}/cancel`,
    {
      method: "POST",
    }
  );
}

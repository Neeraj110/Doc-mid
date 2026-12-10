import { z } from "zod";
import { getAppConfig } from "../../config/env.js";
import type { SupportedFileType } from "../../models/documentModel.js";

export const ALLOWED_MIME_TO_FILE_TYPE: Record<string, SupportedFileType> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/csv": "csv",
  "application/csv": "csv",
  "text/plain": "txt",
};

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".csv", ".txt"]);

function hasAllowedExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  for (const ext of ALLOWED_EXTENSIONS) {
    if (lower.endsWith(ext)) return true;
  }
  return false;
}

/**
 * Verifies file signature (magic bytes) for PDF, DOCX, CSV, and TXT.
 */
export function verifyFileSignature(
  fileType: SupportedFileType,
  header: Buffer
): { valid: boolean; reason?: string } {
  if (header.length === 0) {
    return { valid: false, reason: "File contains no readable bytes." };
  }

  if (fileType === "pdf") {
    const signature = header.subarray(0, 5).toString("ascii");
    if (signature !== "%PDF-") {
      return {
        valid: false,
        reason: "Invalid PDF signature (expected %PDF- header).",
      };
    }
    return { valid: true };
  }

  if (fileType === "docx") {
    // DOCX is a ZIP container starting with PK\x03\x04
    const isZip =
      header.length >= 4 &&
      header[0] === 0x50 &&
      header[1] === 0x4b &&
      header[2] === 0x03 &&
      header[3] === 0x04;
    if (!isZip) {
      return {
        valid: false,
        reason: "Invalid DOCX signature (expected ZIP container header).",
      };
    }
    return { valid: true };
  }

  // CSV and TXT must not contain binary NUL bytes
  if (header.includes(0x00)) {
    return {
      valid: false,
      reason: `Invalid ${fileType.toUpperCase()} content (binary NUL byte detected).`,
    };
  }

  return { valid: true };
}

export const documentIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid document ID format"),
});

export function getInitiateUploadSchema() {
  const { MAX_FILE_SIZE } = getAppConfig();
  return z.object({
    fileName: z
      .string()
      .trim()
      .min(1, "File name is required")
      .max(255, "File name is too long")
      .refine(hasAllowedExtension, {
        message: "Supported file extensions are .pdf, .docx, .csv, and .txt",
      }),
    mimeType: z
      .string()
      .trim()
      .toLowerCase()
      .refine((mime) => mime in ALLOWED_MIME_TO_FILE_TYPE, {
        message: "Unsupported MIME type. Allowed: PDF, DOCX, CSV, TXT",
      }),
    sizeBytes: z
      .number()
      .int()
      .min(1, "File cannot be empty")
      .max(
        MAX_FILE_SIZE,
        `File exceeds maximum allowed size (${MAX_FILE_SIZE} bytes)`
      ),
    fileHeaderBase64: z.string().trim().max(512).optional(),
    title: z.string().trim().min(1).max(255).optional(),
    checksumSha256: z
      .string()
      .trim()
      .regex(/^[a-fA-F0-9]{64}$/, "Invalid SHA-256 checksum")
      .optional(),
    visibility: z.enum(["private", "shared", "public"]).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  });
}

export const presignPartsSchema = z.object({
  partNumbers: z
    .array(z.number().int().min(1).max(10000))
    .min(1, "At least one part number is required")
    .max(50, "Maximum 50 part URLs can be presigned per request"),
});

const uploadedPartItemSchema = z.object({
  partNumber: z.number().int().min(1).max(10000),
  etag: z.string().trim().min(1, "ETag is required"),
  sizeBytes: z.number().int().min(1, "Part sizeBytes must be positive"),
});

export const recordPartsSchema = z.object({
  parts: z
    .array(uploadedPartItemSchema)
    .min(1, "At least one uploaded part is required")
    .max(100),
});

export const completeUploadSchema = z.object({
  parts: z.array(uploadedPartItemSchema).min(1).max(10000).optional(),
});

export const listDocumentsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  type: z.enum(["pdf", "docx", "csv", "txt"]).optional(),
  status: z
    .enum([
      "pending",
      "uploading",
      "queued",
      "extracting",
      "chunking",
      "embedding",
      "indexed",
      "failed",
      "ready",
      "processing",
    ])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

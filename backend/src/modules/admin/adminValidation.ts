import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const adminUserIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid user ID format"),
});

export const adminDocIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid document ID format"),
});

export const adminJobIdParamSchema = z.object({
  jobId: z.string().trim().min(1, "Job ID is required"),
});

export const adminUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
  blockedReason: z.string().trim().max(300).optional(),
});

export const adminDocumentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  fileType: z.enum(["pdf", "docx", "csv", "txt"]).optional(),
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
    ])
    .optional(),
});

export const adminJobsQuerySchema = z.object({
  state: z
    .enum(["waiting", "active", "completed", "failed", "delayed"])
    .default("failed"),
  start: z.coerce.number().int().min(0).default(0),
  end: z.coerce.number().int().min(0).max(200).default(24),
});

export const analyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(30),
});

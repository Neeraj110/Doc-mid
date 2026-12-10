import { z } from "zod";

const MIN_S3_PART_BYTES = 5 * 1024 * 1024; // 5 MB AWS S3 minimum non-final part size
const MAX_S3_OBJECT_BYTES = 5 * 1024 * 1024 * 1024 * 1024; // 5 TB

const envConfigSchema = z
  .object({
    MAX_FILE_SIZE: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_S3_OBJECT_BYTES)
      .default(1073741824), // 1 GB
    MULTIPART_CHUNK_SIZE: z.coerce
      .number()
      .int()
      .min(MIN_S3_PART_BYTES, "MULTIPART_CHUNK_SIZE must be at least 5 MB (5242880 bytes)")
      .max(5 * 1024 * 1024 * 1024)
      .default(10485760), // 10 MB
    USER_STORAGE_QUOTA_BYTES: z.coerce
      .number()
      .int()
      .min(1024 * 1024)
      .default(5 * 1024 * 1024 * 1024), // 5 GB per user
    MAX_CONCURRENT_PARTS: z.coerce.number().int().min(1).max(16).default(4),
    MAX_CHUNK_SIZE: z.coerce.number().int().min(200).max(8000).default(1000),
    CHUNK_OVERLAP: z.coerce.number().int().min(0).max(4000).default(200),
    EMBEDDING_BATCH_SIZE: z.coerce.number().int().min(1).max(250).default(50),
    EMBEDDING_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(4),
    MAX_PROCESSING_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    // Parser-specific memory & file safety limits
    MAX_INGESTION_FILE_BYTES: z.coerce
      .number()
      .int()
      .min(1024 * 1024)
      .default(1073741824), // 1 GB streamed to temp disk
    MAX_PDF_PARSE_BYTES: z.coerce
      .number()
      .int()
      .min(1024 * 1024)
      .default(150 * 1024 * 1024), // 150 MB PDF parser ceiling
    MAX_DOCX_PARSE_BYTES: z.coerce
      .number()
      .int()
      .min(1024 * 1024)
      .default(100 * 1024 * 1024), // 100 MB DOCX parser ceiling
  })
  .refine((data) => data.CHUNK_OVERLAP < data.MAX_CHUNK_SIZE, {
    message: "CHUNK_OVERLAP must be strictly less than MAX_CHUNK_SIZE",
    path: ["CHUNK_OVERLAP"],
  })
  .refine((data) => data.MULTIPART_CHUNK_SIZE <= data.MAX_FILE_SIZE, {
    message: "MULTIPART_CHUNK_SIZE cannot exceed MAX_FILE_SIZE",
    path: ["MULTIPART_CHUNK_SIZE"],
  });

export type AppRuntimeConfig = z.infer<typeof envConfigSchema>;

let cachedConfig: AppRuntimeConfig | null = null;

export function getAppConfig(): AppRuntimeConfig {
  if (cachedConfig) return cachedConfig;
  const parsed = envConfigSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  cachedConfig = parsed.data;
  return cachedConfig;
}

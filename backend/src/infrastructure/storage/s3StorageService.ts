import { createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import crypto from "node:crypto";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListPartsCommand,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getS3Bucket, getS3Client } from "./s3Client.js";

export interface CompletedS3Part {
  partNumber: number;
  etag: string;
}

export interface PresignedPartUrl {
  partNumber: number;
  url: string;
  expiresInSeconds: number;
}

export interface S3UploadedPartInfo {
  partNumber: number;
  etag: string;
  sizeBytes: number;
}

export function stripEtagQuotes(etag: string): string {
  return etag.trim().replace(/^"+|"+$/g, "");
}

function normalizeEtagForS3(etag: string): string {
  return `"${stripEtagQuotes(etag)}"`;
}

export function isS3NotFoundError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const err = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    err.name === "NoSuchUpload" ||
    err.Code === "NoSuchUpload" ||
    err.name === "NoSuchKey" ||
    err.Code === "NoSuchKey" ||
    err.$metadata?.httpStatusCode === 404
  );
}

/**
 * Note on S3 bucket configuration:
 * - CORS must set `ExposeHeaders: ["ETag"]` so browser clients can read ETags after PUTing parts.
 * - Configure an S3 Lifecycle rule (`AbortIncompleteMultipartUpload`, e.g., 1 day) as defense-in-depth
 *   alongside UploadSession expiration cleanup.
 */
export async function createMultipartUpload(params: {
  key: string;
  contentType: string;
  metadata?: Record<string, string>;
}): Promise<{ uploadId: string; bucket: string }> {
  const client = getS3Client();
  const bucket = getS3Bucket();

  const response = await client.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: params.key,
      ContentType: params.contentType,
      Metadata: params.metadata,
    })
  );

  if (!response.UploadId) {
    throw new Error("S3 did not return an UploadId for multipart upload.");
  }

  return { uploadId: response.UploadId, bucket };
}

export async function getPresignedPartUrls(params: {
  key: string;
  uploadId: string;
  partNumbers: number[];
  expiresInSeconds?: number;
}): Promise<PresignedPartUrl[]> {
  const client = getS3Client();
  const bucket = getS3Bucket();
  const expiresIn = params.expiresInSeconds ?? 900;

  return Promise.all(
    params.partNumbers.map(async (partNumber) => {
      const command = new UploadPartCommand({
        Bucket: bucket,
        Key: params.key,
        UploadId: params.uploadId,
        PartNumber: partNumber,
      });

      const url = await getSignedUrl(client, command, { expiresIn });
      return { partNumber, url, expiresInSeconds: expiresIn };
    })
  );
}

export async function completeMultipartUpload(params: {
  key: string;
  uploadId: string;
  parts: CompletedS3Part[];
}): Promise<{ etag?: string; location?: string }> {
  const client = getS3Client();
  const bucket = getS3Bucket();

  const sortedParts = [...params.parts]
    .sort((a, b) => a.partNumber - b.partNumber)
    .map((part) => ({
      PartNumber: part.partNumber,
      ETag: normalizeEtagForS3(part.etag),
    }));

  const response = await client.send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: params.key,
      UploadId: params.uploadId,
      MultipartUpload: {
        Parts: sortedParts,
      },
    })
  );

  return {
    etag: response.ETag,
    location: response.Location,
  };
}

export async function abortMultipartUpload(params: {
  key: string;
  uploadId: string;
}): Promise<void> {
  const client = getS3Client();
  const bucket = getS3Bucket();

  try {
    await client.send(
      new AbortMultipartUploadCommand({
        Bucket: bucket,
        Key: params.key,
        UploadId: params.uploadId,
      })
    );
  } catch (error) {
    if (!isS3NotFoundError(error)) {
      throw error;
    }
  }
}

export async function listUploadedParts(params: {
  key: string;
  uploadId: string;
}): Promise<S3UploadedPartInfo[]> {
  const client = getS3Client();
  const bucket = getS3Bucket();
  const collected: S3UploadedPartInfo[] = [];

  let partNumberMarker: string | undefined;
  let isTruncated = true;

  while (isTruncated) {
    const response = await client.send(
      new ListPartsCommand({
        Bucket: bucket,
        Key: params.key,
        UploadId: params.uploadId,
        PartNumberMarker: partNumberMarker,
      })
    );

    for (const part of response.Parts ?? []) {
      if (part.PartNumber && part.ETag) {
        collected.push({
          partNumber: part.PartNumber,
          etag: stripEtagQuotes(part.ETag),
          sizeBytes: part.Size ?? 0,
        });
      }
    }

    isTruncated = Boolean(response.IsTruncated);
    partNumberMarker = response.NextPartNumberMarker;
  }

  return collected.sort((a, b) => a.partNumber - b.partNumber);
}

export async function deleteS3Object(key: string): Promise<void> {
  const client = getS3Client();
  const bucket = getS3Bucket();

  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
      })
    );
  } catch (error) {
    if (!isS3NotFoundError(error)) {
      throw error;
    }
  }
}

export async function getPresignedDownloadUrl(
  key: string,
  expiresInSeconds = 300
): Promise<string> {
  const client = getS3Client();
  const bucket = getS3Bucket();

  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
  });

  return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
}

/**
 * Fetches only the leading N bytes from S3 for magic-byte file signature verification.
 */
export async function readS3ObjectHeader(
  key: string,
  byteCount = 64
): Promise<Buffer> {
  const client = getS3Client();
  const bucket = getS3Bucket();

  const response = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      Range: `bytes=0-${Math.max(0, byteCount - 1)}`,
    })
  );

  if (!response.Body) {
    throw new Error(`Empty response body when reading header for S3 key: ${key}`);
  }

  const bytes = await response.Body.transformToByteArray();
  return Buffer.from(bytes);
}

/**
 * Streams an S3 object directly to a temporary file on disk while enforcing `maxBytes`
 * so multi-hundred-MB or 1 GB files never buffer entirely into Node.js heap.
 */
export async function downloadS3ObjectToTempFile(
  key: string,
  maxBytes: number
): Promise<{ filePath: string; byteCount: number }> {
  const client = getS3Client();
  const bucket = getS3Bucket();

  const response = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    })
  );

  if (!response.Body) {
    throw new Error(`Empty response body when downloading S3 key: ${key}`);
  }

  const ext = path.extname(key) || ".tmp";
  const tempFilePath = path.join(
    os.tmpdir(),
    `docmind-${crypto.randomUUID()}${ext}`
  );

  let byteCount = 0;
  const byteLimiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      byteCount += chunk.length;
      if (byteCount > maxBytes) {
        callback(
          new Error(
            `Downloaded file exceeded ingestion size limit (${maxBytes} bytes).`
          )
        );
        return;
      }
      callback(null, chunk);
    },
  });

  const bodyStream =
    response.Body instanceof Readable
      ? response.Body
      : Readable.fromWeb(
          response.Body.transformToWebStream() as Parameters<
            typeof Readable.fromWeb
          >[0]
        );

  try {
    await pipeline(bodyStream, byteLimiter, createWriteStream(tempFilePath));
    return { filePath: tempFilePath, byteCount };
  } catch (error) {
    await fs.unlink(tempFilePath).catch(() => {});
    throw error;
  }
}

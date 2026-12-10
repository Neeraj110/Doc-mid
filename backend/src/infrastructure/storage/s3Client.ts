import { S3Client } from "@aws-sdk/client-s3";

let s3ClientInstance: S3Client | null = null;

function getRequiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`${key} is not defined in environment variables.`);
  }
  return value;
}

export function getS3Bucket(): string {
  return getRequiredEnv("AWS_S3_BUCKET");
}

export function getS3Region(): string {
  return process.env.AWS_REGION || "ap-south-1";
}

/**
 * Creates a singleton S3 client.
 * In production, prefers IAM role / default AWS credential chain when explicit keys are omitted.
 */
export function getS3Client(): S3Client {
  if (s3ClientInstance) {
    return s3ClientInstance;
  }

  const region = getS3Region();
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim();
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd && (!accessKeyId || !secretAccessKey)) {
    throw new Error(
      "AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must be set in non-production environments."
    );
  }

  s3ClientInstance = new S3Client({
    region,
    ...(accessKeyId && secretAccessKey
      ? {
          credentials: {
            accessKeyId,
            secretAccessKey,
          },
        }
      : {}),
  });

  return s3ClientInstance;
}

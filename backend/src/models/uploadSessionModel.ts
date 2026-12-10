import mongoose, { type Document, type Model, Schema, type Types } from "mongoose";
import type { StorageProvider, SupportedFileType } from "./documentModel.js";

export type UploadSessionStatus =
  | "initiated"
  | "in_progress"
  | "completing"
  | "completed"
  | "aborting"
  | "aborted"
  | "expired";

export interface IUploadPart {
  partNumber: number;
  etag: string;
  sizeBytes: number;
  uploadedAt: Date;
}

export interface IUploadSession {
  userId: Types.ObjectId;
  documentId?: Types.ObjectId;
  uploadId: string;
  storageProvider: StorageProvider;
  storageBucket?: string;
  storageKey: string;
  fileName: string;
  fileType: SupportedFileType;
  mimeType: string;
  totalSizeBytes: number;
  chunkSizeBytes: number;
  totalParts: number;
  parts: IUploadPart[];
  uploadedBytes: number;
  status: UploadSessionStatus;
  expiresAt: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UploadSessionDocument = IUploadSession & Document;

const uploadPartSchema = new Schema<IUploadPart>(
  {
    partNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    etag: {
      type: String,
      required: true,
      trim: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const uploadSessionSchema = new Schema<IUploadSession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    documentId: {
      type: Schema.Types.ObjectId,
      ref: "Document",
    },
    uploadId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    storageProvider: {
      type: String,
      enum: ["s3", "r2", "gcs", "local"],
      default: "s3",
    },
    storageBucket: {
      type: String,
      trim: true,
    },
    storageKey: {
      type: String,
      required: true,
      trim: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileType: {
      type: String,
      enum: ["pdf", "docx", "csv", "txt"],
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
    },
    totalSizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    chunkSizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    totalParts: {
      type: Number,
      required: true,
      min: 1,
    },
    parts: {
      type: [uploadPartSchema],
      default: [],
    },
    uploadedBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: [
        "initiated",
        "in_progress",
        "completing",
        "completed",
        "aborting",
        "aborted",
        "expired",
      ],
      default: "initiated",
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

uploadSessionSchema.index({ userId: 1, status: 1, createdAt: -1 });
// TTL index: MongoDB automatically deletes expired upload sessions
uploadSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const UploadSessionModel: Model<IUploadSession> =
  mongoose.models.UploadSession ??
  mongoose.model<IUploadSession>("UploadSession", uploadSessionSchema);

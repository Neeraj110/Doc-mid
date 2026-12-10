import mongoose, { type Document, type Model, Schema, type Types } from "mongoose";

export type SupportedFileType = "pdf" | "docx" | "csv" | "txt";
export type StorageProvider = "s3" | "r2" | "gcs" | "local";
export type DocumentVisibility = "private" | "shared" | "public";
export type DocumentPermissionLevel = "read" | "write";
export type DocumentProcessingStatus =
  | "pending"
  | "uploading"
  | "queued"
  | "extracting"
  | "chunking"
  | "embedding"
  | "indexed"
  | "failed";

export interface IDocumentPermission {
  userId: Types.ObjectId;
  permission: DocumentPermissionLevel;
  grantedAt: Date;
}

export interface IDocument {
  ownerId: Types.ObjectId;
  title: string;
  originalName: string;
  fileType: SupportedFileType;
  mimeType: string;
  sizeBytes: number;
  checksumSha256?: string;
  storageProvider: StorageProvider;
  storageBucket?: string;
  storageKey: string;
  visibility: DocumentVisibility;
  sharedWith: IDocumentPermission[];
  status: DocumentProcessingStatus;
  processingProgress: number;
  jobId?: string;
  activeIngestionRunId?: string;
  ingestionLeaseExpiresAt?: Date;
  errorMessage?: string;
  pageCount?: number;
  wordCount?: number;
  chunkCount: number;
  embeddingModel?: string;
  embeddingDimensions?: number;
  tags: string[];
  isDeleted: boolean;
  deletedAt?: Date;
  processedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type DocumentRecord = IDocument & Document;

const documentPermissionSchema = new Schema<IDocumentPermission>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    permission: {
      type: String,
      enum: ["read", "write"],
      default: "read",
    },
    grantedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const documentSchema = new Schema<IDocument>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    originalName: {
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
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    checksumSha256: {
      type: String,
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
    visibility: {
      type: String,
      enum: ["private", "shared", "public"],
      default: "private",
    },
    sharedWith: {
      type: [documentPermissionSchema],
      default: [],
    },
    status: {
      type: String,
      enum: [
        "pending",
        "uploading",
        "queued",
        "extracting",
        "chunking",
        "embedding",
        "indexed",
        "failed",
      ],
      default: "pending",
    },
    processingProgress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    jobId: {
      type: String,
      trim: true,
    },
    activeIngestionRunId: {
      type: String,
      trim: true,
    },
    ingestionLeaseExpiresAt: {
      type: Date,
    },
    errorMessage: {
      type: String,
      trim: true,
    },
    pageCount: {
      type: Number,
      min: 0,
    },
    wordCount: {
      type: Number,
      min: 0,
    },
    chunkCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    embeddingModel: {
      type: String,
      trim: true,
    },
    embeddingDimensions: {
      type: Number,
      min: 1,
    },
    tags: {
      type: [String],
      default: [],
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
    },
    processedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

documentSchema.index({ ownerId: 1, isDeleted: 1, createdAt: -1 });
documentSchema.index({ "sharedWith.userId": 1, isDeleted: 1, createdAt: -1 });
documentSchema.index({ ownerId: 1, checksumSha256: 1 }, { sparse: true });
documentSchema.index({ status: 1, createdAt: 1 });

export const DocumentModel: Model<IDocument> =
  mongoose.models.Document ?? mongoose.model<IDocument>("Document", documentSchema);

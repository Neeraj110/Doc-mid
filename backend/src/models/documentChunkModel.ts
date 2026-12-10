import mongoose, { type Document, type Model, Schema, type Types } from "mongoose";
import type { DocumentVisibility, SupportedFileType } from "./documentModel.js";

export interface IChunkMetadata {
  sourceFileName: string;
  fileType: SupportedFileType;
  pageNumber?: number;
  sectionTitle?: string;
  headingPath?: string[];
  startChar?: number;
  endChar?: number;
  rowStart?: number;
  rowEnd?: number;
}

export interface IDocumentChunk {
  documentId: Types.ObjectId;
  // Denormalized ACL fields so MongoDB $vectorSearch pre-filters work without $lookup
  ownerId: Types.ObjectId;
  allowedUserIds: Types.ObjectId[];
  visibility: DocumentVisibility;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  contentHash?: string;
  embedding: number[];
  embeddingModel: string;
  metadata: IChunkMetadata;
  createdAt: Date;
  updatedAt: Date;
}

export type DocumentChunkDocument = IDocumentChunk & Document;

const chunkMetadataSchema = new Schema<IChunkMetadata>(
  {
    sourceFileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileType: {
      type: String,
      enum: ["pdf", "docx", "csv", "txt"],
      required: true,
    },
    pageNumber: {
      type: Number,
      min: 1,
    },
    sectionTitle: {
      type: String,
      trim: true,
    },
    headingPath: {
      type: [String],
      default: undefined,
    },
    startChar: {
      type: Number,
      min: 0,
    },
    endChar: {
      type: Number,
      min: 0,
    },
    rowStart: {
      type: Number,
      min: 0,
    },
    rowEnd: {
      type: Number,
      min: 0,
    },
  },
  { _id: false }
);

const documentChunkSchema = new Schema<IDocumentChunk>(
  {
    documentId: {
      type: Schema.Types.ObjectId,
      ref: "Document",
      required: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    allowedUserIds: {
      type: [Schema.Types.ObjectId],
      ref: "User",
      default: [],
    },
    visibility: {
      type: String,
      enum: ["private", "shared", "public"],
      default: "private",
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    content: {
      type: String,
      required: true,
    },
    tokenCount: {
      type: Number,
      required: true,
      min: 0,
    },
    contentHash: {
      type: String,
      trim: true,
    },
    embedding: {
      type: [Number],
      required: true,
      // Exclude heavy embedding vectors from standard queries unless explicitly projected
      select: false,
    },
    embeddingModel: {
      type: String,
      required: true,
      trim: true,
    },
    metadata: {
      type: chunkMetadataSchema,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

documentChunkSchema.index({ documentId: 1, chunkIndex: 1 }, { unique: true });
documentChunkSchema.index({ ownerId: 1, documentId: 1 });
documentChunkSchema.index({ allowedUserIds: 1, documentId: 1 });
// Fallback keyword search index; in MongoDB Atlas also create a Vector Search index on `embedding`
// (filtering on `ownerId`, `allowedUserIds`, `visibility`, `documentId`) and an Atlas Search index on `content`.
documentChunkSchema.index({ content: "text", "metadata.sectionTitle": "text" });

export const DocumentChunkModel: Model<IDocumentChunk> =
  mongoose.models.DocumentChunk ??
  mongoose.model<IDocumentChunk>("DocumentChunk", documentChunkSchema);

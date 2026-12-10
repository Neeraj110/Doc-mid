import mongoose, { type Document, type Model, Schema, type Types } from "mongoose";

export type UsageAction =
  | "embedding"
  | "chat"
  | "rerank"
  | "document_upload"
  | "document_processing";

export type UsageStatus = "success" | "failed";

export interface IUsageLog {
  userId: Types.ObjectId;
  documentId?: Types.ObjectId;
  conversationId?: Types.ObjectId;
  action: UsageAction;
  model?: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  storageBytesDelta?: number;
  estimatedCostUsd: number;
  latencyMs?: number;
  status: UsageStatus;
  errorMessage?: string;
  createdAt: Date;
}

export type UsageLogDocument = IUsageLog & Document;

const usageLogSchema = new Schema<IUsageLog>(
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
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
    },
    action: {
      type: String,
      enum: [
        "embedding",
        "chat",
        "rerank",
        "document_upload",
        "document_processing",
      ],
      required: true,
    },
    model: {
      type: String,
      trim: true,
    },
    promptTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    completionTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    storageBytesDelta: {
      type: Number,
    },
    estimatedCostUsd: {
      type: Number,
      default: 0,
      min: 0,
    },
    latencyMs: {
      type: Number,
      min: 0,
    },
    status: {
      type: String,
      enum: ["success", "failed"],
      default: "success",
    },
    errorMessage: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  {
    // Usage logs are append-only; omit updatedAt to reduce document and index overhead
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

usageLogSchema.index({ createdAt: -1, action: 1 });
usageLogSchema.index({ userId: 1, createdAt: -1 });
usageLogSchema.index({ model: 1, createdAt: -1 }, { sparse: true });

export const UsageLogModel: Model<IUsageLog> =
  mongoose.models.UsageLog ??
  mongoose.model<IUsageLog>("UsageLog", usageLogSchema);

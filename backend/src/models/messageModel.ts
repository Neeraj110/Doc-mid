import mongoose, { type Document, type Model, Schema, type Types } from "mongoose";

export type MessageRole = "user" | "assistant" | "system";
export type MessageStatus = "streaming" | "completed" | "failed" | "stopped";

export interface ICitation {
  documentId: Types.ObjectId;
  chunkId: Types.ObjectId;
  fileName: string;
  pageNumber?: number;
  sectionTitle?: string;
  chunkIndex?: number;
  snippet: string;
  highlights?: Array<[number, number]>;
  vectorScore?: number;
  keywordScore?: number;
  rerankScore?: number;
}

export interface ITokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface IRetrievalMetrics {
  retrievedChunkIds: Types.ObjectId[];
  latencyMs?: number;
  vectorSearchMs?: number;
  rerankMs?: number;
  generationMs?: number;
  model?: string;
  tokenUsage?: ITokenUsage;
}

export interface IRagEvaluation {
  userRating?: 1 | -1;
  feedback?: string;
  faithfulnessScore?: number;
  relevanceScore?: number;
  contextPrecisionScore?: number;
  evaluatedAt?: Date;
}

export interface IMessage {
  conversationId: Types.ObjectId;
  userId: Types.ObjectId;
  role: MessageRole;
  content: string;
  status: MessageStatus;
  citations: ICitation[];
  retrievalMetrics?: IRetrievalMetrics;
  evaluation?: IRagEvaluation;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type MessageDocument = IMessage & Document;

const citationSchema = new Schema<ICitation>(
  {
    documentId: {
      type: Schema.Types.ObjectId,
      ref: "Document",
      required: true,
    },
    chunkId: {
      type: Schema.Types.ObjectId,
      ref: "DocumentChunk",
      required: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    pageNumber: {
      type: Number,
      min: 1,
    },
    sectionTitle: {
      type: String,
      trim: true,
    },
    chunkIndex: {
      type: Number,
      min: 0,
    },
    snippet: {
      type: String,
      required: true,
      maxlength: 1000,
    },
    highlights: {
      type: [[Number]],
      default: undefined,
    },
    vectorScore: {
      type: Number,
    },
    keywordScore: {
      type: Number,
    },
    rerankScore: {
      type: Number,
    },
  },
  { _id: false }
);

const tokenUsageSchema = new Schema<ITokenUsage>(
  {
    promptTokens: { type: Number, required: true, min: 0 },
    completionTokens: { type: Number, required: true, min: 0 },
    totalTokens: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const retrievalMetricsSchema = new Schema<IRetrievalMetrics>(
  {
    retrievedChunkIds: {
      type: [Schema.Types.ObjectId],
      ref: "DocumentChunk",
      default: [],
    },
    latencyMs: { type: Number, min: 0 },
    vectorSearchMs: { type: Number, min: 0 },
    rerankMs: { type: Number, min: 0 },
    generationMs: { type: Number, min: 0 },
    model: { type: String, trim: true },
    tokenUsage: { type: tokenUsageSchema },
  },
  { _id: false }
);

const ragEvaluationSchema = new Schema<IRagEvaluation>(
  {
    userRating: { type: Number, enum: [1, -1] },
    feedback: { type: String, trim: true, maxlength: 1000 },
    faithfulnessScore: { type: Number, min: 0, max: 1 },
    relevanceScore: { type: Number, min: 0, max: 1 },
    contextPrecisionScore: { type: Number, min: 0, max: 1 },
    evaluatedAt: { type: Date },
  },
  { _id: false }
);

const messageSchema = new Schema<IMessage>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: ["user", "assistant", "system"],
      required: true,
    },
    content: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["streaming", "completed", "failed", "stopped"],
      default: "completed",
    },
    citations: {
      type: [citationSchema],
      default: [],
    },
    retrievalMetrics: {
      type: retrievalMetricsSchema,
    },
    evaluation: {
      type: ragEvaluationSchema,
    },
    errorMessage: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

messageSchema.index({ conversationId: 1, createdAt: 1 });
messageSchema.index({ userId: 1, createdAt: -1 });

export const MessageModel: Model<IMessage> =
  mongoose.models.Message ?? mongoose.model<IMessage>("Message", messageSchema);

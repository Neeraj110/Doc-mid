import mongoose, { type Document, type Model, Schema, type Types } from "mongoose";

export interface IRagConfig {
  topK: number;
  hybridAlpha: number;
  useReranker: boolean;
  model?: string;
}

export interface IConversation {
  userId: Types.ObjectId;
  title: string;
  documentIds: Types.ObjectId[];
  ragConfig: IRagConfig;
  messageCount: number;
  lastMessageAt?: Date;
  lastMessagePreview?: string;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type ConversationDocument = IConversation & Document;

const ragConfigSchema = new Schema<IRagConfig>(
  {
    topK: {
      type: Number,
      default: 6,
      min: 1,
      max: 50,
    },
    hybridAlpha: {
      type: Number,
      default: 0.7,
      min: 0,
      max: 1,
    },
    useReranker: {
      type: Boolean,
      default: true,
    },
    model: {
      type: String,
      trim: true,
    },
  },
  { _id: false }
);

const conversationSchema = new Schema<IConversation>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      default: "New Chat",
      trim: true,
      maxlength: 200,
    },
    documentIds: {
      type: [Schema.Types.ObjectId],
      ref: "Document",
      default: [],
    },
    ragConfig: {
      type: ragConfigSchema,
      default: () => ({}),
    },
    messageCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastMessageAt: {
      type: Date,
    },
    lastMessagePreview: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

conversationSchema.index({ userId: 1, isArchived: 1, isPinned: -1, lastMessageAt: -1 });
conversationSchema.index({ documentIds: 1 });

export const ConversationModel: Model<IConversation> =
  mongoose.models.Conversation ??
  mongoose.model<IConversation>("Conversation", conversationSchema);

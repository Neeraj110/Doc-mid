import { Types } from "mongoose";
import {
  ConversationModel,
  type ConversationDocument,
} from "../../models/conversationModel.js";
import { DocumentModel } from "../../models/documentModel.js";
import {
  MessageModel,
  type ICitation,
  type IRetrievalMetrics,
  type MessageDocument,
} from "../../models/messageModel.js";
import { UsageLogModel } from "../../models/usageLogModel.js";

export async function findOwnedConversations(
  userId: string
): Promise<ConversationDocument[]> {
  return ConversationModel.find({
    userId: new Types.ObjectId(userId),
    isArchived: false,
  })
    .sort({ isPinned: -1, lastMessageAt: -1, updatedAt: -1 })
    .limit(100);
}

export async function findOwnedConversationById(
  conversationId: string,
  userId: string
): Promise<ConversationDocument | null> {
  return ConversationModel.findOne({
    _id: new Types.ObjectId(conversationId),
    userId: new Types.ObjectId(userId),
  });
}

export async function filterAccessibleDocumentIds(
  userId: string,
  documentIds: string[]
): Promise<Types.ObjectId[]> {
  if (documentIds.length === 0) return [];
  const userObjectId = new Types.ObjectId(userId);
  const docObjectIds = documentIds.map((id) => new Types.ObjectId(id));

  const docs = await DocumentModel.find({
    _id: { $in: docObjectIds },
    isDeleted: false,
    $or: [
      { ownerId: userObjectId },
      { "sharedWith.userId": userObjectId },
      { visibility: "public" },
    ],
  }).select("_id");

  return docs.map((d) => d._id);
}

export async function createUserConversation(params: {
  userId: string;
  title?: string;
  documentIds?: Types.ObjectId[];
}): Promise<ConversationDocument> {
  return ConversationModel.create({
    userId: new Types.ObjectId(params.userId),
    title: params.title || "New Chat",
    documentIds: params.documentIds ?? [],
    lastMessageAt: new Date(),
  });
}

export async function updateOwnedConversation(
  conversationId: string,
  userId: string,
  update: Record<string, unknown>
): Promise<ConversationDocument | null> {
  return ConversationModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(conversationId),
      userId: new Types.ObjectId(userId),
    },
    { $set: update },
    { returnDocument: "after" }
  );
}

export async function deleteOwnedConversationAndMessages(
  conversationId: string,
  userId: string
): Promise<boolean> {
  const deleted = await ConversationModel.findOneAndDelete({
    _id: new Types.ObjectId(conversationId),
    userId: new Types.ObjectId(userId),
  });
  if (!deleted) return false;

  await MessageModel.deleteMany({ conversationId: deleted._id });
  return true;
}

export async function listConversationMessages(
  conversationId: string,
  limit = 100
): Promise<MessageDocument[]> {
  return MessageModel.find({
    conversationId: new Types.ObjectId(conversationId),
  })
    .sort({ createdAt: 1 })
    .limit(limit);
}

export async function createChatMessage(params: {
  conversationId: Types.ObjectId;
  userId: string;
  role: "user" | "assistant";
  content: string;
  status: "streaming" | "completed" | "failed" | "stopped";
  citations?: ICitation[];
  retrievalMetrics?: IRetrievalMetrics;
  errorMessage?: string;
}): Promise<MessageDocument> {
  return MessageModel.create({
    conversationId: params.conversationId,
    userId: new Types.ObjectId(params.userId),
    role: params.role,
    content: params.content,
    status: params.status,
    citations: params.citations ?? [],
    retrievalMetrics: params.retrievalMetrics,
    errorMessage: params.errorMessage,
  });
}

export async function updateConversationAfterTurn(params: {
  conversationId: Types.ObjectId;
  preview: string;
  newTitle?: string;
}): Promise<void> {
  await ConversationModel.updateOne(
    { _id: params.conversationId },
    {
      $set: {
        lastMessageAt: new Date(),
        lastMessagePreview: params.preview.slice(0, 190),
        ...(params.newTitle ? { title: params.newTitle } : {}),
      },
      $inc: { messageCount: 2 },
    }
  );
}

export async function updateMessageFeedback(params: {
  conversationId: string;
  messageId: string;
  userId: string;
  rating: "up" | "down" | null;
}): Promise<MessageDocument | null> {
  const update =
    params.rating === null
      ? { $unset: { "evaluation.userRating": 1, "evaluation.evaluatedAt": 1 } }
      : {
          $set: {
            "evaluation.userRating": params.rating === "up" ? 1 : -1,
            "evaluation.evaluatedAt": new Date(),
          },
        };

  return MessageModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(params.messageId),
      conversationId: new Types.ObjectId(params.conversationId),
      userId: new Types.ObjectId(params.userId),
      role: "assistant",
    },
    update,
    { returnDocument: "after" }
  );
}

export async function logChatUsage(params: {
  userId: string;
  conversationId: Types.ObjectId;
  model: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
  status: "success" | "failed";
  errorMessage?: string;
}): Promise<void> {
  await UsageLogModel.create({
    userId: new Types.ObjectId(params.userId),
    conversationId: params.conversationId,
    action: "chat",
    model: params.model,
    promptTokens: params.promptTokens,
    completionTokens: params.completionTokens,
    totalTokens: params.promptTokens + params.completionTokens,
    estimatedCostUsd: params.estimatedCostUsd,
    latencyMs: params.latencyMs,
    status: params.status,
    errorMessage: params.errorMessage,
  });
}

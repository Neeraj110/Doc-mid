import { Types } from "mongoose";
import { ConversationModel } from "../../models/conversationModel.js";
import { DocumentChunkModel } from "../../models/documentChunkModel.js";
import { DocumentModel } from "../../models/documentModel.js";
import { MessageModel } from "../../models/messageModel.js";
import { UsageLogModel } from "../../models/usageLogModel.js";
import { UserModel } from "../../models/userModel.js";
import type {
  AdminDocumentsQuery,
  AdminUsersQuery,
  UpdateUserStatusInput,
} from "./adminTypes.js";

export async function getPlatformCounts() {
  const [
    totalUsers,
    activeUsers,
    blockedUsers,
    totalDocuments,
    totalChunks,
    totalConversations,
    totalMessages,
    docStatsAgg,
  ] = await Promise.all([
    UserModel.countDocuments({}),
    UserModel.countDocuments({ isActive: true }),
    UserModel.countDocuments({ isActive: false }),
    DocumentModel.countDocuments({ isDeleted: false }),
    DocumentChunkModel.countDocuments({}),
    ConversationModel.countDocuments({}),
    MessageModel.countDocuments({}),
    DocumentModel.aggregate<{
      _id: string;
      count: number;
      storageBytes: number;
    }>([
      { $match: { isDeleted: false } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          storageBytes: { $sum: "$sizeBytes" },
        },
      },
    ]),
  ]);

  const documentsByStatus: Record<string, number> = {};
  let totalStorageBytes = 0;
  for (const row of docStatsAgg) {
    documentsByStatus[row._id] = row.count;
    totalStorageBytes += row.storageBytes;
  }

  return {
    users: {
      total: totalUsers,
      active: activeUsers,
      blocked: blockedUsers,
    },
    documents: {
      total: totalDocuments,
      byStatus: documentsByStatus,
      totalStorageBytes,
      totalChunks,
    },
    chat: {
      totalConversations,
      totalMessages,
    },
  };
}

export async function queryAdminUsers(query: AdminUsersQuery) {
  const filter: Record<string, unknown> = {};
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }
  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { email: { $regex: escaped, $options: "i" } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [users, total] = await Promise.all([
    UserModel.find(filter)
      .select(
        "name email role isActive blockedAt blockedReason storageUsedBytes documentCount createdAt updatedAt"
      )
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    UserModel.countDocuments(filter),
  ]);

  return { users, total };
}

export async function updateUserActiveStatus(
  userId: string,
  input: UpdateUserStatusInput
) {
  const update = input.isActive
    ? {
        $set: { isActive: true },
        $unset: { blockedAt: 1, blockedReason: 1 },
      }
    : {
        $set: {
          isActive: false,
          blockedAt: new Date(),
          ...(input.blockedReason ? { blockedReason: input.blockedReason } : {}),
        },
        // Immediately invalidate all refresh & access tokens when blocking a user
        $unset: { refreshTokenHash: 1 },
        $inc: { tokenVersion: 1 },
      };

  return UserModel.findByIdAndUpdate(userId, update, {
    returnDocument: "after",
  }).select(
    "name email role isActive blockedAt blockedReason storageUsedBytes documentCount createdAt updatedAt"
  );
}

export async function queryAdminDocuments(query: AdminDocumentsQuery) {
  const filter: Record<string, unknown> = { isDeleted: false };
  if (query.status) filter.status = query.status;
  if (query.fileType) filter.fileType = query.fileType;
  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { originalName: { $regex: escaped, $options: "i" } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [documents, total] = await Promise.all([
    DocumentModel.find(filter)
      .populate("ownerId", "name email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    DocumentModel.countDocuments(filter),
  ]);

  return { documents, total };
}

export async function findActiveDocumentById(documentId: string) {
  return DocumentModel.findOne({
    _id: new Types.ObjectId(documentId),
    isDeleted: false,
  });
}

export async function adminSoftDeleteDocument(
  documentId: Types.ObjectId,
  ownerId: Types.ObjectId,
  sizeBytes: number,
  wasCountedInQuota: boolean
): Promise<void> {
  await Promise.all([
    DocumentChunkModel.deleteMany({ documentId }),
    DocumentModel.updateOne(
      { _id: documentId },
      { $set: { isDeleted: true, deletedAt: new Date() } }
    ),
  ]);

  if (wasCountedInQuota) {
    await UserModel.updateOne(
      { _id: ownerId },
      [
        {
          $set: {
            documentCount: { $max: [0, { $subtract: ["$documentCount", 1] }] },
            storageUsedBytes: {
              $max: [0, { $subtract: ["$storageUsedBytes", sizeBytes] }],
            },
          },
        },
      ],
      { updatePipeline: true }
    );
  }
}

export async function aggregateUsageAnalytics(days: number) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [byAction, byModel, dailyTrend, storageAgg] = await Promise.all([
    UsageLogModel.aggregate<{
      _id: string;
      calls: number;
      failures: number;
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      estimatedCostUsd: number;
      avgLatencyMs: number;
    }>([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: "$action",
          calls: { $sum: 1 },
          failures: {
            $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] },
          },
          promptTokens: { $sum: "$promptTokens" },
          completionTokens: { $sum: "$completionTokens" },
          totalTokens: { $sum: "$totalTokens" },
          estimatedCostUsd: { $sum: "$estimatedCostUsd" },
          avgLatencyMs: { $avg: "$latencyMs" },
        },
      },
    ]),
    UsageLogModel.aggregate<{
      _id: string | null;
      calls: number;
      totalTokens: number;
      estimatedCostUsd: number;
    }>([
      { $match: { createdAt: { $gte: since }, model: { $exists: true, $ne: null } } },
      {
        $group: {
          _id: "$model",
          calls: { $sum: 1 },
          totalTokens: { $sum: "$totalTokens" },
          estimatedCostUsd: { $sum: "$estimatedCostUsd" },
        },
      },
    ]),
    UsageLogModel.aggregate<{
      _id: string;
      calls: number;
      totalTokens: number;
      estimatedCostUsd: number;
    }>([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          calls: { $sum: 1 },
          totalTokens: { $sum: "$totalTokens" },
          estimatedCostUsd: { $sum: "$estimatedCostUsd" },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    DocumentModel.aggregate<{ totalBytes: number }>([
      { $match: { isDeleted: false } },
      { $group: { _id: null, totalBytes: { $sum: "$sizeBytes" } } },
    ]),
  ]);

  return {
    since,
    byAction,
    byModel,
    dailyTrend,
    totalStorageBytes: storageAgg[0]?.totalBytes ?? 0,
  };
}

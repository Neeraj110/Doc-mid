import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import { Types } from "mongoose";
import {
  estimateGeminiCostUsd,
  estimateTokenCount,
  getGeminiChatModel,
  getGeminiChatModelName,
} from "../../infrastructure/ai/geminiClient.js";
import { ApiError } from "../../utils/apiError.js";
import {
  createChatMessage,
  createUserConversation,
  deleteOwnedConversationAndMessages,
  filterAccessibleDocumentIds,
  findOwnedConversationById,
  findOwnedConversations,
  listConversationMessages,
  logChatUsage,
  updateConversationAfterTurn,
  updateMessageFeedback,
  updateOwnedConversation,
} from "./chatRepository.js";
import type {
  AskQuestionInput,
  ChatSummaryDto,
  CreateChatInput,
  UpdateChatInput,
} from "./chatTypes.js";
import {
  retrieveHybridChunks,
  type RagCitationResult,
  type RetrievalTraceStep,
} from "./ragService.js";

function toChatSummaryDto(doc: {
  _id: Types.ObjectId;
  title: string;
  documentIds: Types.ObjectId[];
  updatedAt: Date;
}): ChatSummaryDto {
  return {
    id: doc._id.toString(),
    title: doc.title,
    documentIds: doc.documentIds.map((id) => id.toString()),
    updatedAt: doc.updatedAt,
  };
}

export async function listUserChats(userId: string): Promise<ChatSummaryDto[]> {
  const chats = await findOwnedConversations(userId);
  return chats.map(toChatSummaryDto);
}

export async function createUserChat(
  userId: string,
  input: CreateChatInput
): Promise<ChatSummaryDto> {
  const validDocIds = input.documentIds
    ? await filterAccessibleDocumentIds(userId, input.documentIds)
    : [];

  const created = await createUserConversation({
    userId,
    title: input.title,
    documentIds: validDocIds,
  });

  return toChatSummaryDto(created);
}

export async function updateUserChat(
  userId: string,
  chatId: string,
  input: UpdateChatInput
): Promise<ChatSummaryDto> {
  const updateFields: Record<string, unknown> = {};
  if (input.title !== undefined) updateFields.title = input.title;
  if (input.isPinned !== undefined) updateFields.isPinned = input.isPinned;
  if (input.isArchived !== undefined) updateFields.isArchived = input.isArchived;
  if (input.documentIds !== undefined) {
    updateFields.documentIds = await filterAccessibleDocumentIds(
      userId,
      input.documentIds
    );
  }

  const updated = await updateOwnedConversation(chatId, userId, updateFields);
  if (!updated) {
    throw ApiError.notFound("Conversation not found.");
  }

  return toChatSummaryDto(updated);
}

export async function deleteUserChat(
  userId: string,
  chatId: string
): Promise<void> {
  const deleted = await deleteOwnedConversationAndMessages(chatId, userId);
  if (!deleted) {
    throw ApiError.notFound("Conversation not found.");
  }
}

export async function getUserChatMessages(userId: string, chatId: string) {
  const conversation = await findOwnedConversationById(chatId, userId);
  if (!conversation) {
    throw ApiError.notFound("Conversation not found.");
  }

  const messages = await listConversationMessages(chatId);
  return messages.map((m) => ({
    id: m._id.toString(),
    role: m.role,
    content: m.content,
    createdAt: m.createdAt,
    feedback:
      m.evaluation?.userRating === 1
        ? ("up" as const)
        : m.evaluation?.userRating === -1
          ? ("down" as const)
          : null,
    citations: m.citations.map((c, idx) => ({
      index: idx + 1,
      documentId: c.documentId.toString(),
      documentName: c.fileName,
      page: c.pageNumber,
      section: c.sectionTitle,
      chunkIndex: c.chunkIndex ?? 0,
      score: c.rerankScore ?? c.vectorScore ?? 0,
      snippet: c.snippet,
      highlights: c.highlights,
    })),
    ...(m.retrievalMetrics?.latencyMs !== undefined
      ? {
          trace: {
            steps: [
              {
                label: "Vector & keyword search",
                count: m.retrievalMetrics.retrievedChunkIds.length,
                ms: m.retrievalMetrics.vectorSearchMs,
              },
              {
                label: "Reranked & generated",
                ms:
                  (m.retrievalMetrics.rerankMs ?? 0) +
                  (m.retrievalMetrics.generationMs ?? 0),
              },
            ],
          },
        }
      : {}),
  }));
}

export interface AskStreamCallbacks {
  onToken: (text: string) => void;
  onCitations: (citations: RagCitationResult[]) => void;
  onTrace: (steps: RetrievalTraceStep[]) => void;
  onDone: (messageId: string) => void;
  onError: (code: string, message: string) => void;
}

export async function streamRagAnswer(params: {
  userId: string;
  chatId: string;
  input: AskQuestionInput;
  signal: AbortSignal;
  callbacks: AskStreamCallbacks;
}): Promise<void> {
  const totalStart = performance.now();
  const conversation = await findOwnedConversationById(
    params.chatId,
    params.userId
  );
  if (!conversation) {
    throw ApiError.notFound("Conversation not found.");
  }

  const scopedDocIds =
    params.input.documentIds && params.input.documentIds.length > 0
      ? params.input.documentIds
      : conversation.documentIds.map((id) => id.toString());

  // Persist user message
  await createChatMessage({
    conversationId: conversation._id,
    userId: params.userId,
    role: "user",
    content: params.input.question,
    status: "completed",
  });

  // Load recent conversation turns for multi-turn context
  const priorMessages = await listConversationMessages(params.chatId, 12);
  const history = priorMessages
    .slice(0, -1)
    .slice(-6)
    .map((m) =>
      m.role === "user"
        ? new HumanMessage(m.content)
        : new AIMessage(m.content)
    );

  const retrieval = await retrieveHybridChunks({
    userId: params.userId,
    conversationId: params.chatId,
    query: params.input.question,
    documentIds: scopedDocIds.length > 0 ? scopedDocIds : undefined,
    topK: conversation.ragConfig.topK,
    hybridAlpha: conversation.ragConfig.hybridAlpha,
    useReranker: conversation.ragConfig.useReranker,
  });

  params.callbacks.onCitations(retrieval.citations);

  const contextBlock =
    retrieval.candidates.length > 0
      ? retrieval.candidates
          .map(
            (c, i) =>
              `[${i + 1}] File: ${c.fileName}${c.pageNumber ? ` (Page ${c.pageNumber})` : c.sectionTitle ? ` (${c.sectionTitle})` : ""}\n${c.content}`
          )
          .join("\n\n---\n\n")
      : "No matching document passages were found.";

  const systemPrompt = [
    "You are DocMind, an enterprise knowledge assistant.",
    "Answer the user's question using ONLY the provided source passages below.",
    "Cite supporting claims inline using bracketed numbers like [1], [2] that match the source passage numbers.",
    "If the provided passages do not contain the answer, clearly state that the uploaded documents do not contain enough information.",
    "",
    "Sources:",
    contextBlock,
  ].join("\n");

  const modelName = conversation.ragConfig.model || getGeminiChatModelName();
  const chatModel = getGeminiChatModel({ streaming: true, temperature: 0.2 });

  const generationStart = performance.now();
  let fullAnswer = "";
  let wasAborted = false;

  try {
    const stream = await chatModel.stream(
      [
        new SystemMessage(systemPrompt),
        ...history,
        new HumanMessage(params.input.question),
      ],
      { signal: params.signal }
    );

    for await (const chunk of stream) {
      if (params.signal.aborted) {
        wasAborted = true;
        break;
      }
      const tokenText =
        typeof chunk.content === "string" ? chunk.content : "";
      if (tokenText) {
        fullAnswer += tokenText;
        params.callbacks.onToken(tokenText);
      }
    }
  } catch (error) {
    if (params.signal.aborted || (error as Error).name === "AbortError") {
      wasAborted = true;
    } else {
      const errMsg =
        error instanceof Error ? error.message : "Failed to generate answer.";
      await logChatUsage({
        userId: params.userId,
        conversationId: conversation._id,
        model: modelName,
        promptTokens: estimateTokenCount(systemPrompt + params.input.question),
        completionTokens: estimateTokenCount(fullAnswer),
        estimatedCostUsd: 0,
        latencyMs: Math.round(performance.now() - totalStart),
        status: "failed",
        errorMessage: errMsg,
      }).catch(() => {});
      params.callbacks.onError("GENERATION_ERROR", errMsg);
      return;
    }
  }

  const generationMs = Math.round(performance.now() - generationStart);
  const totalLatencyMs = Math.round(performance.now() - totalStart);
  const promptTokens = estimateTokenCount(systemPrompt + params.input.question);
  const completionTokens = estimateTokenCount(fullAnswer);

  const traceSteps: RetrievalTraceStep[] = [
    ...retrieval.traceSteps,
    {
      label: "Top chunks sent to model",
      count: retrieval.candidates.length,
      ms: generationMs,
    },
  ];
  params.callbacks.onTrace(traceSteps);

  const assistantMessage = await createChatMessage({
    conversationId: conversation._id,
    userId: params.userId,
    role: "assistant",
    content: fullAnswer,
    status: wasAborted ? "stopped" : "completed",
    citations: retrieval.citations.map((c, idx) => ({
      documentId: new Types.ObjectId(c.documentId),
      chunkId: new Types.ObjectId(retrieval.candidates[idx].chunkId),
      fileName: c.documentName,
      pageNumber: c.page,
      sectionTitle: c.section,
      chunkIndex: c.chunkIndex,
      snippet: c.snippet,
      highlights: c.highlights,
      vectorScore: c.vectorScore,
      keywordScore: c.keywordScore,
      rerankScore: c.rerankScore,
    })),
    retrievalMetrics: {
      retrievedChunkIds: retrieval.candidates.map(
        (c) => new Types.ObjectId(c.chunkId)
      ),
      latencyMs: totalLatencyMs,
      vectorSearchMs: retrieval.vectorSearchMs,
      rerankMs: retrieval.rerankMs,
      generationMs,
      model: modelName,
      tokenUsage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      },
    },
  });

  const autoTitle =
    conversation.title === "New Chat" || conversation.title === "New chat"
      ? params.input.question.length > 48
        ? `${params.input.question.slice(0, 48).trim()}...`
        : params.input.question
      : undefined;

  await Promise.all([
    updateConversationAfterTurn({
      conversationId: conversation._id,
      preview: fullAnswer || params.input.question,
      newTitle: autoTitle,
    }),
    logChatUsage({
      userId: params.userId,
      conversationId: conversation._id,
      model: modelName,
      promptTokens,
      completionTokens,
      estimatedCostUsd: estimateGeminiCostUsd(
        modelName,
        promptTokens,
        completionTokens
      ),
      latencyMs: totalLatencyMs,
      status: "success",
    }),
  ]);

  params.callbacks.onDone(assistantMessage._id.toString());
}

export async function setChatMessageFeedback(params: {
  userId: string;
  chatId: string;
  messageId: string;
  rating: "up" | "down" | null;
}) {
  const updated = await updateMessageFeedback({
    conversationId: params.chatId,
    messageId: params.messageId,
    userId: params.userId,
    rating: params.rating,
  });

  if (!updated) {
    throw ApiError.notFound("Message not found.");
  }

  return {
    messageId: updated._id.toString(),
    feedback: params.rating,
  };
}

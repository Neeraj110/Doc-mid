import type { Request, Response } from "express";
import { ApiError } from "../../utils/apiError.js";
import { ApiResponse } from "../../utils/apiResponse.js";
import {
  createUserChat,
  deleteUserChat,
  getUserChatMessages,
  listUserChats,
  setChatMessageFeedback,
  streamRagAnswer,
  updateUserChat,
} from "./chatService.js";
import {
  askQuestionSchema,
  chatIdParamSchema,
  createChatSchema,
  messageFeedbackParamSchema,
  messageFeedbackSchema,
  updateChatSchema,
} from "./chatValidation.js";

function getAuthenticatedUserId(req: Request): string {
  if (!req.user) {
    throw ApiError.unauthorized("Authentication required.");
  }
  return req.user.userId;
}

function writeSseEvent(res: Response, event: string, data: unknown): void {
  if (res.writableEnded) return;
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

/**
 * GET /api/v1/chats
 */
export async function listChats(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const chats = await listUserChats(userId);
  ApiResponse.send(res, 200, chats, "Conversations fetched successfully.");
}

/**
 * POST /api/v1/chats
 */
export async function createChat(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const input = createChatSchema.parse(req.body ?? {});
  const chat = await createUserChat(userId, input);
  ApiResponse.send(res, 201, chat, "Conversation created.");
}

/**
 * PATCH /api/v1/chats/:id
 */
export async function updateChat(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = chatIdParamSchema.parse(req.params);
  const input = updateChatSchema.parse(req.body);
  const chat = await updateUserChat(userId, id, input);
  ApiResponse.send(res, 200, chat, "Conversation updated.");
}

/**
 * DELETE /api/v1/chats/:id
 */
export async function deleteChat(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = chatIdParamSchema.parse(req.params);
  await deleteUserChat(userId, id);
  ApiResponse.send(res, 200, null, "Conversation deleted.");
}

/**
 * GET /api/v1/chats/:id/messages
 */
export async function getMessages(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = chatIdParamSchema.parse(req.params);
  const messages = await getUserChatMessages(userId, id);
  ApiResponse.send(res, 200, messages, "Messages fetched successfully.");
}

/**
 * POST /api/v1/chats/:id/ask (Server-Sent Events)
 */
export async function askQuestion(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = chatIdParamSchema.parse(req.params);
  const input = askQuestionSchema.parse(req.body);

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const abortController = new AbortController();
  req.on("close", () => {
    abortController.abort();
  });

  try {
    await streamRagAnswer({
      userId,
      chatId: id,
      input,
      signal: abortController.signal,
      callbacks: {
        onToken: (text) => writeSseEvent(res, "token", { text }),
        onCitations: (citations) =>
          writeSseEvent(res, "citations", { citations }),
        onTrace: (steps) => writeSseEvent(res, "trace", { steps }),
        onDone: (messageId) => {
          writeSseEvent(res, "done", { messageId });
          res.end();
        },
        onError: (code, message) => {
          writeSseEvent(res, "error", { code, message });
          res.end();
        },
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to stream answer.";
    writeSseEvent(res, "error", { code: "ASK_FAILED", message });
    if (!res.writableEnded) {
      res.end();
    }
  }
}

/**
 * PATCH /api/v1/chats/:id/messages/:messageId/feedback
 */
export async function submitMessageFeedback(
  req: Request,
  res: Response
): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id, messageId } = messageFeedbackParamSchema.parse(req.params);
  const { rating } = messageFeedbackSchema.parse(req.body);
  const data = await setChatMessageFeedback({
    userId,
    chatId: id,
    messageId,
    rating,
  });

  ApiResponse.send(res, 200, data, "Feedback saved.");
}

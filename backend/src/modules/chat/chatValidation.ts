import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const chatIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid conversation ID format"),
});

export const createChatSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  documentIds: z.array(z.string().regex(objectIdRegex)).max(50).optional(),
});

export const updateChatSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  documentIds: z.array(z.string().regex(objectIdRegex)).max(50).optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});

export const askQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "Question is required")
    .max(4000, "Question is too long"),
  documentIds: z.array(z.string().regex(objectIdRegex)).max(50).optional(),
});

export const messageFeedbackParamSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid conversation ID format"),
  messageId: z.string().regex(objectIdRegex, "Invalid message ID format"),
});

export const messageFeedbackSchema = z.object({
  rating: z.enum(["up", "down"]).nullable(),
});

import {
  ChatGoogleGenerativeAI,
  GoogleGenerativeAIEmbeddings,
} from "@langchain/google-genai";
import { EMBEDDING_DIMENSIONS } from "../../config/vectorDb.js";

function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY is not defined in environment variables.");
  }
  return key;
}

export function getGeminiChatModelName(): string {
  return process.env.GEMINI_CHAT_MODEL || "gemini-2.5-flash";
}

export function getGeminiEmbeddingModelName(): string {
  return process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
}

export function getGeminiEmbeddings(): GoogleGenerativeAIEmbeddings {
  return new GoogleGenerativeAIEmbeddings({
    apiKey: getGeminiApiKey(),
    model: getGeminiEmbeddingModelName(),
    outputDimensionality: EMBEDDING_DIMENSIONS,
  });
}

export function getGeminiChatModel(options?: {
  temperature?: number;
  maxOutputTokens?: number;
  streaming?: boolean;
}): ChatGoogleGenerativeAI {
  return new ChatGoogleGenerativeAI({
    apiKey: getGeminiApiKey(),
    model: getGeminiChatModelName(),
    temperature: options?.temperature ?? 0.2,
    maxOutputTokens: options?.maxOutputTokens,
    streaming: options?.streaming ?? false,
    streamUsage: true,
  });
}

export function estimateTokenCount(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateGeminiCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number
): number {
  const lower = model.toLowerCase();
  if (lower.includes("embedding")) {
    // Approximate $0.15 per 1M input tokens
    return Number(((promptTokens / 1_000_000) * 0.15).toFixed(6));
  }
  if (lower.includes("pro")) {
    return Number(
      (
        (promptTokens / 1_000_000) * 1.25 +
        (completionTokens / 1_000_000) * 5.0
      ).toFixed(6)
    );
  }
  // Gemini Flash tier approximation ($0.15 / 1M input, $0.60 / 1M output)
  return Number(
    (
      (promptTokens / 1_000_000) * 0.15 +
      (completionTokens / 1_000_000) * 0.6
    ).toFixed(6)
  );
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    const reason = signal.reason;
    return Promise.reject(
      reason instanceof Error
        ? reason
        : new Error(typeof reason === "string" ? reason : "Embedding aborted")
    );
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      const reason = signal?.reason;
      reject(
        reason instanceof Error
          ? reason
          : new Error(typeof reason === "string" ? reason : "Embedding aborted")
      );
    };

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function embedSingleBatchWithRetry(
  embeddings: GoogleGenerativeAIEmbeddings,
  batch: string[],
  signal?: AbortSignal
): Promise<number[][]> {
  const MAX_RETRIES = 4;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    if (signal?.aborted) {
      const reason = signal.reason;
      throw reason instanceof Error
        ? reason
        : new Error(typeof reason === "string" ? reason : "Embedding aborted");
    }

    try {
      const batchVectors = await embeddings.embedDocuments(batch);
      const hasEmptyOrMismatched =
        batchVectors.length !== batch.length ||
        batchVectors.some(
          (vec) => !Array.isArray(vec) || vec.length !== EMBEDDING_DIMENSIONS
        );

      if (!hasEmptyOrMismatched) {
        return batchVectors;
      }

      if (attempt === MAX_RETRIES) {
        throw new Error(
          `Embedding batch failed validation: expected ${batch.length} vectors of ${EMBEDDING_DIMENSIONS} dimensions.`
        );
      }
    } catch (error) {
      if (signal?.aborted || attempt === MAX_RETRIES) {
        throw error;
      }
    }

    const backoffMs = 800 * 2 ** attempt + Math.floor(Math.random() * 250);
    await sleepWithAbort(backoffMs, signal);
  }

  throw new Error("Embedding batch failed after retries.");
}

export async function embedTextsInBatches(
  texts: string[],
  batchSize = Number(process.env.EMBEDDING_BATCH_SIZE || 100),
  signal?: AbortSignal
): Promise<{ vectors: number[][]; estimatedTokens: number; model: string }> {
  const embeddings = getGeminiEmbeddings();
  const model = getGeminiEmbeddingModelName();
  const safeBatchSize = Math.max(1, batchSize);
  const vectors: number[][] = [];
  let estimatedTokens = 0;

  for (let i = 0; i < texts.length; i += safeBatchSize) {
    const batch = texts.slice(i, i + safeBatchSize);
    for (const item of batch) {
      estimatedTokens += estimateTokenCount(item);
    }
    const batchVectors = await embedSingleBatchWithRetry(
      embeddings,
      batch,
      signal
    );
    vectors.push(...batchVectors);
  }

  return { vectors, estimatedTokens, model };
}

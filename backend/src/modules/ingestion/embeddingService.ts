import { getAppConfig } from "../../config/env.js";
import {
  embedTextsInBatches,
  estimateGeminiCostUsd,
  getGeminiEmbeddingModelName,
} from "../../infrastructure/ai/geminiClient.js";

export interface EmbeddedBatchResult {
  vectors: number[][];
  estimatedTokens: number;
  estimatedCostUsd: number;
  model: string;
}

export async function embedChunkTexts(
  texts: string[],
  signal?: AbortSignal
): Promise<EmbeddedBatchResult> {
  const { EMBEDDING_BATCH_SIZE } = getAppConfig();
  // Gemini batchEmbedContents supports up to 100 texts per HTTP request
  const effectiveBatchSize = Math.max(EMBEDDING_BATCH_SIZE, 100);
  const { vectors, estimatedTokens, model } = await embedTextsInBatches(
    texts,
    effectiveBatchSize,
    signal
  );
  const estimatedCostUsd = estimateGeminiCostUsd(model, estimatedTokens, 0);

  return {
    vectors,
    estimatedTokens,
    estimatedCostUsd,
    model,
  };
}

export { getGeminiEmbeddingModelName };

import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { Types } from "mongoose";
import {
  buildVectorAclFilter,
  TEXT_INDEX_NAME,
  VECTOR_INDEX_NAME,
} from "../../config/vectorDb.js";
import {
  estimateGeminiCostUsd,
  estimateTokenCount,
  getGeminiChatModel,
  getGeminiChatModelName,
  getGeminiEmbeddings,
} from "../../infrastructure/ai/geminiClient.js";
import { DocumentChunkModel } from "../../models/documentChunkModel.js";
import { UsageLogModel } from "../../models/usageLogModel.js";

export interface RetrievedChunkCandidate {
  chunkId: string;
  documentId: string;
  fileName: string;
  pageNumber?: number;
  sectionTitle?: string;
  chunkIndex: number;
  content: string;
  vectorScore: number;
  keywordScore: number;
  rrfScore: number;
  rerankScore: number;
}

export interface RagCitationResult {
  index: number;
  documentId: string;
  documentName: string;
  page?: number;
  section?: string;
  chunkIndex: number;
  score: number;
  vectorScore?: number;
  keywordScore?: number;
  rerankScore?: number;
  snippet: string;
  highlights: Array<[number, number]>;
}

export interface RetrievalTraceStep {
  label: string;
  count?: number;
  ms?: number;
}

export interface HybridRetrievalResult {
  candidates: RetrievedChunkCandidate[];
  citations: RagCitationResult[];
  traceSteps: RetrievalTraceStep[];
  vectorSearchMs: number;
  rerankMs: number;
}

interface RawChunkRow {
  _id: Types.ObjectId;
  documentId: Types.ObjectId;
  chunkIndex: number;
  content: string;
  embedding?: number[];
  score?: number;
  metadata: {
    sourceFileName: string;
    pageNumber?: number;
    sectionTitle?: string;
  };
}

function isAtlasSearchUnavailable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("not enabled") ||
    message.includes("CommandNotFound") ||
    message.includes("no such command") ||
    message.includes("Atlas") ||
    message.includes("$vectorSearch") ||
    message.includes("$search")
  );
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function computeHighlights(
  snippet: string,
  query: string
): Array<[number, number]> {
  const terms = Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 3)
    )
  ).slice(0, 6);

  if (terms.length === 0) return [];

  const lower = snippet.toLowerCase();
  const spans: Array<[number, number]> = [];

  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx !== -1) {
      // Expand to sentence/phrase boundaries if possible, or highlight term window
      spans.push([idx, idx + term.length]);
    }
  }

  return spans.sort((a, b) => a[0] - b[0]);
}

async function runVectorSearch(params: {
  queryVector: number[];
  userId: string;
  documentIds?: string[];
  limit: number;
}): Promise<Array<RawChunkRow & { vectorScore: number }>> {
  const aclFilter = buildVectorAclFilter(params.userId, params.documentIds);

  try {
    const rows = await DocumentChunkModel.aggregate<
      RawChunkRow & { vectorScore: number }
    >([
      {
        $vectorSearch: {
          index: VECTOR_INDEX_NAME,
          path: "embedding",
          queryVector: params.queryVector,
          numCandidates: Math.max(40, params.limit * 5),
          limit: params.limit,
          filter: aclFilter,
        },
      },
      {
        $project: {
          documentId: 1,
          chunkIndex: 1,
          content: 1,
          metadata: 1,
          vectorScore: { $meta: "vectorSearchScore" },
        },
      },
    ]);
    return rows;
  } catch (error) {
    if (!isAtlasSearchUnavailable(error)) {
      throw error;
    }

    // Standalone local mongod fallback: in-memory cosine similarity over ACL-filtered chunks
    const localRows = await DocumentChunkModel.find(aclFilter)
      .select("+embedding documentId chunkIndex content metadata")
      .limit(500)
      .lean<RawChunkRow[]>();

    return localRows
      .map((row) => ({
        ...row,
        vectorScore: row.embedding
          ? cosineSimilarity(params.queryVector, row.embedding)
          : 0,
      }))
      .sort((a, b) => b.vectorScore - a.vectorScore)
      .slice(0, params.limit);
  }
}

async function runKeywordSearch(params: {
  query: string;
  userId: string;
  documentIds?: string[];
  limit: number;
}): Promise<Array<RawChunkRow & { keywordScore: number }>> {
  const userObjectId = new Types.ObjectId(params.userId);
  const docObjectIds = params.documentIds?.map((id) => new Types.ObjectId(id));

  try {
    const mustFilters: Record<string, unknown>[] = [];
    if (docObjectIds && docObjectIds.length > 0) {
      mustFilters.push({ in: { path: "documentId", value: docObjectIds } });
    }

    const rows = await DocumentChunkModel.aggregate<
      RawChunkRow & { keywordScore: number }
    >([
      {
        $search: {
          index: TEXT_INDEX_NAME,
          compound: {
            must: [
              {
                text: {
                  query: params.query,
                  path: ["content", "metadata.sectionTitle"],
                },
              },
            ],
            filter: [
              {
                compound: {
                  should: [
                    { equals: { path: "ownerId", value: userObjectId } },
                    { equals: { path: "allowedUserIds", value: userObjectId } },
                    { equals: { path: "visibility", value: "public" } },
                  ],
                  minimumShouldMatch: 1,
                },
              },
              ...mustFilters,
            ],
          },
        },
      },
      { $limit: params.limit },
      {
        $project: {
          documentId: 1,
          chunkIndex: 1,
          content: 1,
          metadata: 1,
          keywordScore: { $meta: "searchScore" },
        },
      },
    ]);

    return rows;
  } catch (error) {
    if (!isAtlasSearchUnavailable(error)) {
      throw error;
    }

    // Standard MongoDB $text index fallback
    const aclFilter = buildVectorAclFilter(params.userId, params.documentIds);
    const rows = await DocumentChunkModel.find(
      { ...aclFilter, $text: { $search: params.query } },
      { score: { $meta: "textScore" } }
    )
      .select("documentId chunkIndex content metadata")
      .sort({ score: { $meta: "textScore" } })
      .limit(params.limit)
      .lean<Array<RawChunkRow & { score?: number }>>();

    return rows.map((row) => ({
      ...row,
      keywordScore: row.score ?? 0,
    }));
  }
}

async function rerankCandidatesWithGemini(params: {
  userId: string;
  conversationId?: string;
  query: string;
  candidates: RetrievedChunkCandidate[];
  topK: number;
}): Promise<RetrievedChunkCandidate[]> {
  if (params.candidates.length <= 1) {
    return params.candidates.slice(0, params.topK);
  }

  const maxToRerank = params.candidates.slice(0, 15);
  const modelName = getGeminiChatModelName();
  const chatModel = getGeminiChatModel({ temperature: 0 });

  const passagesText = maxToRerank
    .map(
      (c, i) =>
        `[${i}] (${c.fileName})\n${c.content.slice(0, 500).replace(/\s+/g, " ")}`
    )
    .join("\n\n");

  const systemPrompt =
    "You are a search relevance reranker. Score each candidate passage from 0.0 to 1.0 based on how directly it answers the user query. Return ONLY a JSON array of objects: [{\"index\": number, \"score\": number}].";
  const userPrompt = `Query: ${params.query}\n\nPassages:\n${passagesText}`;

  const startedAt = performance.now();

  try {
    const response = await chatModel.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(userPrompt),
    ]);

    const rawText =
      typeof response.content === "string"
        ? response.content
        : JSON.stringify(response.content);

    const jsonMatch = rawText.match(/\[[\s\S]*\]/);
    const promptTokens = estimateTokenCount(systemPrompt + userPrompt);
    const completionTokens = estimateTokenCount(rawText);

    await UsageLogModel.create({
      userId: new Types.ObjectId(params.userId),
      conversationId: params.conversationId
        ? new Types.ObjectId(params.conversationId)
        : undefined,
      action: "rerank",
      model: modelName,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      estimatedCostUsd: estimateGeminiCostUsd(
        modelName,
        promptTokens,
        completionTokens
      ),
      latencyMs: Math.round(performance.now() - startedAt),
      status: "success",
    }).catch(() => {});

    if (!jsonMatch) {
      return maxToRerank.slice(0, params.topK);
    }

    const parsed = JSON.parse(jsonMatch[0]) as Array<{
      index: number;
      score: number;
    }>;
    const scoreMap = new Map<number, number>();
    for (const item of parsed) {
      if (
        typeof item.index === "number" &&
        typeof item.score === "number" &&
        item.index >= 0 &&
        item.index < maxToRerank.length
      ) {
        scoreMap.set(item.index, Math.min(1, Math.max(0, item.score)));
      }
    }

    return maxToRerank
      .map((candidate, idx) => ({
        ...candidate,
        rerankScore: scoreMap.get(idx) ?? candidate.rerankScore,
      }))
      .sort((a, b) => b.rerankScore - a.rerankScore)
      .slice(0, params.topK);
  } catch {
    return maxToRerank.slice(0, params.topK);
  }
}

export async function retrieveHybridChunks(params: {
  userId: string;
  conversationId?: string;
  query: string;
  documentIds?: string[];
  topK?: number;
  hybridAlpha?: number;
  useReranker?: boolean;
}): Promise<HybridRetrievalResult> {
  const topK = params.topK ?? 6;
  const hybridAlpha = params.hybridAlpha ?? 0.7;
  const useReranker = params.useReranker ?? true;
  const traceSteps: RetrievalTraceStep[] = [];

  // 1. Embed query
  const embedStart = performance.now(); 
  const embeddings = getGeminiEmbeddings();
  const queryVector = await embeddings.embedQuery(params.query);
  const embedMs = Math.round(performance.now() - embedStart);
  traceSteps.push({ label: "Question embedded with Gemini", ms: embedMs });

  // 2. Hybrid search (vector + keyword in parallel)
  const searchStart = performance.now();
  const fetchLimit = Math.max(20, topK * 3);
  const [vectorRows, keywordRows] = await Promise.all([
    runVectorSearch({
      queryVector,
      userId: params.userId,
      documentIds: params.documentIds,
      limit: fetchLimit,
    }),
    runKeywordSearch({
      query: params.query,
      userId: params.userId,
      documentIds: params.documentIds,
      limit: fetchLimit,
    }),
  ]);
  const vectorSearchMs = Math.round(performance.now() - searchStart);

  // 3. Reciprocal Rank Fusion (RRF)
  const RRF_K = 60;
  const merged = new Map<string, RetrievedChunkCandidate>();

  vectorRows.forEach((row, rank) => {
    const chunkId = row._id.toString();
    const rrfContribution = hybridAlpha * (1 / (RRF_K + rank + 1));
    merged.set(chunkId, {
      chunkId,
      documentId: row.documentId.toString(),
      fileName: row.metadata.sourceFileName,
      pageNumber: row.metadata.pageNumber,
      sectionTitle: row.metadata.sectionTitle,
      chunkIndex: row.chunkIndex,
      content: row.content,
      vectorScore: row.vectorScore,
      keywordScore: 0,
      rrfScore: rrfContribution,
      rerankScore: Math.min(1, Math.max(0, row.vectorScore)),
    });
  });

  keywordRows.forEach((row, rank) => {
    const chunkId = row._id.toString();
    const rrfContribution = (1 - hybridAlpha) * (1 / (RRF_K + rank + 1));
    const existing = merged.get(chunkId);
    if (existing) {
      existing.keywordScore = row.keywordScore;
      existing.rrfScore += rrfContribution;
    } else {
      merged.set(chunkId, {
        chunkId,
        documentId: row.documentId.toString(),
        fileName: row.metadata.sourceFileName,
        pageNumber: row.metadata.pageNumber,
        sectionTitle: row.metadata.sectionTitle,
        chunkIndex: row.chunkIndex,
        content: row.content,
        vectorScore: 0,
        keywordScore: row.keywordScore,
        rrfScore: rrfContribution,
        rerankScore: 0.5,
      });
    }
  });

  const fusedCandidates = Array.from(merged.values()).sort(
    (a, b) => b.rrfScore - a.rrfScore
  );

  traceSteps.push({
    label: "Vector search & keyword search",
    count: fusedCandidates.length,
    ms: vectorSearchMs,
  });

  // 4. Rerank candidates
  const rerankStart = performance.now();
  const finalCandidates = useReranker
    ? await rerankCandidatesWithGemini({
        userId: params.userId,
        conversationId: params.conversationId,
        query: params.query,
        candidates: fusedCandidates,
        topK,
      })
    : fusedCandidates.slice(0, topK);
  const rerankMs = Math.round(performance.now() - rerankStart);

  traceSteps.push({
    label: useReranker ? "Merged & reranked candidates" : "Merged candidates",
    count: finalCandidates.length,
    ms: rerankMs,
  });

  const citations: RagCitationResult[] = finalCandidates.map((c, idx) => {
    const snippet = c.content.slice(0, 950);
    return {
      index: idx + 1,
      documentId: c.documentId,
      documentName: c.fileName,
      page: c.pageNumber,
      section: c.sectionTitle,
      chunkIndex: c.chunkIndex,
      score: Number(c.rerankScore.toFixed(2)),
      vectorScore: Number(c.vectorScore.toFixed(4)),
      keywordScore: Number(c.keywordScore.toFixed(4)),
      rerankScore: Number(c.rerankScore.toFixed(4)),
      snippet,
      highlights: computeHighlights(snippet, params.query),
    };
  });

  return {
    candidates: finalCandidates,
    citations,
    traceSteps,
    vectorSearchMs,
    rerankMs,
  };
}

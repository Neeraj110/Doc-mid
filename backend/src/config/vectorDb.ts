import { MongoDBAtlasVectorSearch } from "@langchain/mongodb";
import type { EmbeddingsInterface } from "@langchain/core/embeddings";
import mongoose, { Types } from "mongoose";
import { DocumentChunkModel } from "../models/documentChunkModel.js";

export const VECTOR_INDEX_NAME =
  process.env.MONGODB_VECTOR_INDEX || "document_chunks_vector_index";

export const TEXT_INDEX_NAME =
  process.env.MONGODB_TEXT_INDEX || "document_chunks_text_index";

export const EMBEDDING_DIMENSIONS = Number(
  process.env.EMBEDDING_DIMENSIONS || 3072
);

/**
 * MongoDB Atlas Vector Search index definition for `documentchunks`.
 * Filter fields match the denormalized ACL & scoping fields on DocumentChunkModel.
 */
export const vectorSearchIndexDefinition = {
  name: VECTOR_INDEX_NAME,
  type: "vectorSearch",
  definition: {
    fields: [
      {
        type: "vector",
        path: "embedding",
        numDimensions: EMBEDDING_DIMENSIONS,
        similarity: "cosine",
      },
      { type: "filter", path: "ownerId" },
      { type: "filter", path: "allowedUserIds" },
      { type: "filter", path: "visibility" },
      { type: "filter", path: "documentId" },
    ],
  },
} as const;

/**
 * MongoDB Atlas Search (BM25 / keyword) index definition for hybrid search.
 */
export const textSearchIndexDefinition = {
  name: TEXT_INDEX_NAME,
  type: "search",
  definition: {
    mappings: {
      dynamic: false,
      fields: {
        content: { type: "string", analyzer: "lucene.standard" },
        "metadata.sectionTitle": { type: "string", analyzer: "lucene.standard" },
        ownerId: { type: "objectId" },
        allowedUserIds: { type: "objectId" },
        visibility: { type: "token" },
        documentId: { type: "objectId" },
      },
    },
  },
} as const;

/**
 * Ensures Atlas Vector Search and Atlas Search indexes exist on `documentchunks`.
 * Gracefully skips if connected to standalone local `mongod` (which does not support `createSearchIndex`).
 */
export async function ensureVectorIndexes(): Promise<void> {
  const collection =
    DocumentChunkModel.collection as unknown as mongoose.mongo.Collection<mongoose.mongo.Document>;

  try {
    const existing = await collection.listSearchIndexes().toArray();
    const existingNames = new Set(existing.map((idx: { name: string }) => idx.name));

    if (!existingNames.has(VECTOR_INDEX_NAME)) {
      await collection.createSearchIndex(vectorSearchIndexDefinition);
      console.info(`[VectorDB] Created Atlas Vector Search index: ${VECTOR_INDEX_NAME}`);
    }

    if (!existingNames.has(TEXT_INDEX_NAME)) {
      await collection.createSearchIndex(textSearchIndexDefinition);
      console.info(`[VectorDB] Created Atlas Search index: ${TEXT_INDEX_NAME}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Standalone local mongod does not have mongot / Atlas Search enabled
    if (
      message.includes("not enabled") ||
      message.includes("CommandNotFound") ||
      message.includes("no such command") ||
      message.includes("Atlas")
    ) {
      console.warn(
        "[VectorDB] Atlas Search/Vector Search is unavailable on this MongoDB instance (standalone local mongod). " +
          "Use MongoDB Atlas or Atlas Local CLI for $vectorSearch."
      );
      return;
    }
    console.warn("[VectorDB] Failed to verify search indexes:", message);
  }
}

/**
 * Returns a LangChain MongoDBAtlasVectorSearch instance backed by `DocumentChunkModel`.
 */
export function getLangChainVectorStore(
  embeddings: EmbeddingsInterface
): MongoDBAtlasVectorSearch {
  const collection =
    DocumentChunkModel.collection as unknown as ConstructorParameters<
      typeof MongoDBAtlasVectorSearch
    >[1]["collection"];

  return new MongoDBAtlasVectorSearch(embeddings, {
    collection,
    indexName: VECTOR_INDEX_NAME,
    textKey: "content",
    embeddingKey: "embedding",
  });
}

/**
 * Builds an ACL-aware pre-filter for MongoDB `$vectorSearch` so users only retrieve
 * chunks from documents they own, have been shared on, or that are public.
 */
export function buildVectorAclFilter(
  userId: string | Types.ObjectId,
  documentIds?: Array<string | Types.ObjectId>
): Record<string, unknown> {
  const userObjectId =
    typeof userId === "string" ? new Types.ObjectId(userId) : userId;

  const aclFilter: Record<string, unknown> = {
    $or: [
      { ownerId: userObjectId },
      { allowedUserIds: userObjectId },
      { visibility: "public" },
    ],
  };

  if (documentIds && documentIds.length > 0) {
    const docObjectIds = documentIds.map((id) =>
      typeof id === "string" ? new Types.ObjectId(id) : id
    );
    return {
      $and: [aclFilter, { documentId: { $in: docObjectIds } }],
    };
  }

  return aclFilter;
}

import crypto from "node:crypto";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { getAppConfig } from "../../config/env.js";
import { estimateTokenCount } from "../../infrastructure/ai/geminiClient.js";
import type { ExtractedSegment } from "./textExtractor.js";

export interface IngestionChunk {
  chunkIndex: number;
  content: string;
  tokenCount: number;
  contentHash: string;
  pageNumber?: number;
  sectionTitle?: string;
  startChar: number;
  endChar: number;
  rowStart?: number;
  rowEnd?: number;
}

export function createDocumentTextSplitter(): RecursiveCharacterTextSplitter {
  const { MAX_CHUNK_SIZE, CHUNK_OVERLAP } = getAppConfig();
  return new RecursiveCharacterTextSplitter({
    chunkSize: MAX_CHUNK_SIZE,
    chunkOverlap: CHUNK_OVERLAP,
    separators: ["\n\n", "\n", ". ", "? ", "! ", " ", ""],
  });
}

export async function splitSegmentIntoChunks(params: {
  splitter: RecursiveCharacterTextSplitter;
  segment: ExtractedSegment;
  startingChunkIndex: number;
  globalCharOffset: number;
}): Promise<{ chunks: IngestionChunk[]; nextGlobalOffset: number }> {
  const rawChunks = await params.splitter.splitText(params.segment.text);
  const chunks: IngestionChunk[] = [];
  let localSearchCursor = 0;

  for (let i = 0; i < rawChunks.length; i += 1) {
    const content = rawChunks[i]!.trim();
    if (!content) continue;

    const foundAt = params.segment.text.indexOf(content, localSearchCursor);
    const startChar =
      params.globalCharOffset +
      (foundAt !== -1 ? foundAt : localSearchCursor);
    const endChar = startChar + content.length;
    if (foundAt !== -1) {
      localSearchCursor = foundAt + Math.max(1, Math.floor(content.length / 2));
    }

    chunks.push({
      chunkIndex: params.startingChunkIndex + chunks.length,
      content,
      tokenCount: estimateTokenCount(content),
      contentHash: crypto.createHash("sha256").update(content).digest("hex"),
      pageNumber: params.segment.pageNumber,
      sectionTitle: params.segment.sectionTitle,
      startChar,
      endChar,
      rowStart: params.segment.rowStart,
      rowEnd: params.segment.rowEnd,
    });
  }

  return {
    chunks,
    nextGlobalOffset: params.globalCharOffset + params.segment.text.length + 2,
  };
}

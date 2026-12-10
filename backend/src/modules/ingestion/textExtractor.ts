import { createReadStream } from "node:fs";
import readline from "node:readline";
import { Worker } from "node:worker_threads";
import { getAppConfig } from "../../config/env.js";
import type { SupportedFileType } from "../../models/documentModel.js";
import type { ExtractedWorkerSegment } from "./documentExtractWorker.js";
import { cleanExtractedText, countWords } from "./textCleaner.js";

export interface ExtractedSegment {
  text: string;
  pageNumber?: number;
  sectionTitle?: string;
  rowStart?: number;
  rowEnd?: number;
}

export interface StreamedExtractionStats {
  pageCount?: number;
  wordCount: number;
  segmentCount: number;
}

const PDF_PAGE_BATCH_SIZE = 25;
const DOCX_SEGMENT_BATCH_SIZE = 8;
const TXT_BATCH_CHAR_LIMIT = 64_000;
const CSV_ROWS_PER_SEGMENT = 50;

function createAbortError(signal?: AbortSignal): Error {
  const reason = signal?.reason;
  if (reason instanceof Error) return reason;
  const err = new Error(
    typeof reason === "string" && reason.length > 0
      ? reason
      : "Document extraction aborted"
  );
  err.name = "AbortError";
  return err;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createAbortError(signal);
  }
}

export function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function getWorkerScriptUrl(): URL {
  const workerFileName = import.meta.url.endsWith(".ts")
    ? "./documentExtractWorker.ts"
    : "./documentExtractWorker.js";
  return new URL(workerFileName, import.meta.url);
}

function getSanitizedWorkerExecArgv(): string[] {
  const filtered: string[] = [];
  const argv = process.execArgv;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "-e" || arg === "--eval" || arg === "-p" || arg === "--print") {
      i += 1;
      continue;
    }
    if (arg.startsWith("--eval=") || arg.startsWith("--print=")) {
      continue;
    }
    filtered.push(arg);
  }
  return filtered;
}

class OffThreadExtractorClient {
  private readonly worker: Worker;
  private nextRequestId = 1;
  private closed = false;
  private readonly pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();
  private readonly signal?: AbortSignal;
  private readonly abortListener?: () => void;

  constructor(signal?: AbortSignal) {
    this.signal = signal;
    throwIfAborted(signal);

    this.worker = new Worker(getWorkerScriptUrl(), {
      execArgv: getSanitizedWorkerExecArgv(),
    });

    this.worker.on(
      "message",
      (msg: {
        id: number;
        type: string;
        totalPages?: number;
        totalSegments?: number;
        segments?: ExtractedWorkerSegment[];
        message?: string;
      }) => {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);

        if (msg.type === "error") {
          entry.reject(
            new Error(msg.message || "Document extraction worker failed")
          );
          return;
        }
        entry.resolve(msg);
      }
    );

    this.worker.on("error", (err) => {
      this.rejectAllPending(
        err instanceof Error ? err : new Error(String(err))
      );
    });

    this.worker.on("exit", (code) => {
      this.closed = true;
      if (code !== 0) {
        this.rejectAllPending(
          new Error(`Document extraction worker exited with code ${code}`)
        );
      } else {
        this.rejectAllPending(
          new Error("Document extraction worker exited unexpectedly")
        );
      }
    });

    if (signal) {
      this.abortListener = () => {
        const abortErr = createAbortError(signal);
        this.rejectAllPending(abortErr);
        void this.terminate();
      };
      signal.addEventListener("abort", this.abortListener, { once: true });
    }
  }

  private rejectAllPending(error: Error): void {
    for (const [id, entry] of this.pending.entries()) {
      this.pending.delete(id);
      entry.reject(error);
    }
  }

  private call<T>(payload: Record<string, unknown>): Promise<T> {
    throwIfAborted(this.signal);
    if (this.closed) {
      return Promise.reject(new Error("Document extraction worker is closed"));
    }

    const id = this.nextRequestId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
      });
      this.worker.postMessage({ id, ...payload });
    });
  }

  async init(
    filePath: string,
    fileType: "pdf" | "docx"
  ): Promise<{ totalPages?: number; totalSegments?: number }> {
    return this.call({ type: "init", filePath, fileType });
  }

  async nextPdfBatch(
    startPage: number,
    endPage: number
  ): Promise<{ segments: ExtractedWorkerSegment[] }> {
    return this.call({ type: "nextPdfBatch", startPage, endPage });
  }

  async nextDocxBatch(
    batchIndex: number,
    batchSize: number
  ): Promise<{ segments: ExtractedWorkerSegment[] }> {
    return this.call({ type: "nextDocxBatch", batchIndex, batchSize });
  }

  async terminate(): Promise<void> {
    if (this.signal && this.abortListener) {
      this.signal.removeEventListener("abort", this.abortListener);
    }
    if (this.closed) return;
    this.closed = true;
    try {
      await Promise.race([
        new Promise<void>((resolve) => {
          const id = this.nextRequestId++;
          this.pending.set(id, {
            resolve: () => resolve(),
            reject: () => resolve(),
          });
          this.worker.postMessage({ id, type: "close" });
        }),
        new Promise<void>((resolve) => setTimeout(resolve, 1000)),
      ]);
    } catch {
      // Ignore postMessage errors during shutdown
    }
    await this.worker.terminate().catch(() => {});
  }
}

async function* extractPdfSegments(
  filePath: string,
  fileSizeBytes: number,
  stats: StreamedExtractionStats,
  signal?: AbortSignal
): AsyncGenerator<ExtractedSegment> {
  const { MAX_PDF_PARSE_BYTES } = getAppConfig();
  if (fileSizeBytes > MAX_PDF_PARSE_BYTES) {
    throw new Error(
      `PDF exceeds parser limit (${MAX_PDF_PARSE_BYTES} bytes). Split large PDFs before ingestion.`
    );
  }

  const extractor = new OffThreadExtractorClient(signal);
  let nextBatchPromise: Promise<{ segments: ExtractedWorkerSegment[] }> | null =
    null;

  try {
    const initResult = await extractor.init(filePath, "pdf");
    const totalPages = Math.max(1, initResult.totalPages || 1);
    stats.pageCount = totalPages;

    const requestBatch = (startPage: number) => {
      const endPage = Math.min(totalPages, startPage + PDF_PAGE_BATCH_SIZE - 1);
      return extractor.nextPdfBatch(startPage, endPage);
    };

    nextBatchPromise = requestBatch(1);

    for (
      let startPage = 1;
      startPage <= totalPages;
      startPage += PDF_PAGE_BATCH_SIZE
    ) {
      throwIfAborted(signal);
      const batch = await nextBatchPromise!;
      const followingStartPage = startPage + PDF_PAGE_BATCH_SIZE;
      // Prefetch the next PDF batch on the worker thread while downstream chunking/embedding runs
      nextBatchPromise =
        followingStartPage <= totalPages
          ? requestBatch(followingStartPage)
          : null;

      for (const page of batch.segments) {
        throwIfAborted(signal);
        stats.wordCount += page.wordCount;
        stats.segmentCount += 1;
        yield {
          text: page.text,
          pageNumber: page.pageNumber,
        };
      }
    }
  } finally {
    if (nextBatchPromise) {
      nextBatchPromise.catch(() => {});
    }
    await extractor.terminate();
  }
}

async function* extractDocxSegments(
  filePath: string,
  fileSizeBytes: number,
  stats: StreamedExtractionStats,
  signal?: AbortSignal
): AsyncGenerator<ExtractedSegment> {
  const { MAX_DOCX_PARSE_BYTES } = getAppConfig();
  if (fileSizeBytes > MAX_DOCX_PARSE_BYTES) {
    throw new Error(
      `DOCX exceeds parser limit (${MAX_DOCX_PARSE_BYTES} bytes).`
    );
  }

  const extractor = new OffThreadExtractorClient(signal);
  try {
    const initResult = await extractor.init(filePath, "docx");
    const totalSegments = initResult.totalSegments ?? 0;

    for (
      let batchIndex = 0;
      batchIndex * DOCX_SEGMENT_BATCH_SIZE < totalSegments;
      batchIndex += 1
    ) {
      throwIfAborted(signal);
      const batch = await extractor.nextDocxBatch(
        batchIndex,
        DOCX_SEGMENT_BATCH_SIZE
      );
      for (const seg of batch.segments) {
        throwIfAborted(signal);
        stats.wordCount += seg.wordCount;
        stats.segmentCount += 1;
        yield {
          text: seg.text,
          sectionTitle: seg.sectionTitle,
        };
      }
    }
  } finally {
    await extractor.terminate();
  }
}

async function* extractCsvSegments(
  filePath: string,
  stats: StreamedExtractionStats,
  signal?: AbortSignal
): AsyncGenerator<ExtractedSegment> {
  throwIfAborted(signal);
  const stream = createReadStream(filePath, { encoding: "utf-8" });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  let header: string | null = null;
  let batchLines: string[] = [];
  let rowNumber = 0;
  let batchStartRow = 2;

  try {
    for await (const rawLine of rl) {
      throwIfAborted(signal);
      const line = rawLine.trim();
      if (!line) continue;
      rowNumber += 1;

      if (header === null) {
        header = line;
        continue;
      }

      if (batchLines.length === 0) {
        batchStartRow = rowNumber;
      }
      batchLines.push(line);

      if (batchLines.length >= CSV_ROWS_PER_SEGMENT) {
        const segmentText = cleanExtractedText(
          `${header}\n${batchLines.join("\n")}`
        );
        if (segmentText) {
          stats.wordCount += countWords(segmentText);
          stats.segmentCount += 1;
          yield {
            text: segmentText,
            rowStart: batchStartRow,
            rowEnd: rowNumber,
            sectionTitle: `Rows ${batchStartRow}-${rowNumber}`,
          };
        }
        batchLines = [];
      }
    }

    throwIfAborted(signal);
    if (batchLines.length > 0 && header !== null) {
      const segmentText = cleanExtractedText(
        `${header}\n${batchLines.join("\n")}`
      );
      if (segmentText) {
        stats.wordCount += countWords(segmentText);
        stats.segmentCount += 1;
        yield {
          text: segmentText,
          rowStart: batchStartRow,
          rowEnd: rowNumber,
          sectionTitle: `Rows ${batchStartRow}-${rowNumber}`,
        };
      }
    } else if (header !== null && stats.segmentCount === 0) {
      const cleanedHeader = cleanExtractedText(header);
      if (cleanedHeader) {
        stats.wordCount += countWords(cleanedHeader);
        stats.segmentCount += 1;
        yield {
          text: cleanedHeader,
          rowStart: 1,
          rowEnd: 1,
          sectionTitle: "CSV Header",
        };
      }
    }
  } finally {
    rl.close();
    stream.destroy();
  }
}

async function* extractTxtSegments(
  filePath: string,
  stats: StreamedExtractionStats,
  signal?: AbortSignal
): AsyncGenerator<ExtractedSegment> {
  throwIfAborted(signal);
  const stream = createReadStream(filePath, { encoding: "utf-8" });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  let buffer = "";

  try {
    for await (const line of rl) {
      throwIfAborted(signal);
      buffer += `${line}\n`;
      if (buffer.length >= TXT_BATCH_CHAR_LIMIT) {
        const cleaned = cleanExtractedText(buffer);
        if (cleaned) {
          stats.wordCount += countWords(cleaned);
          stats.segmentCount += 1;
          yield { text: cleaned };
        }
        buffer = "";
      }
    }

    throwIfAborted(signal);
    if (buffer.trim().length > 0) {
      const cleaned = cleanExtractedText(buffer);
      if (cleaned) {
        stats.wordCount += countWords(cleaned);
        stats.segmentCount += 1;
        yield { text: cleaned };
      }
    }
  } finally {
    rl.close();
    stream.destroy();
  }
}

export async function* streamExtractedSegmentsFromFile(params: {
  filePath: string;
  fileType: SupportedFileType;
  fileSizeBytes: number;
  stats: StreamedExtractionStats;
  signal?: AbortSignal;
}): AsyncGenerator<ExtractedSegment> {
  switch (params.fileType) {
    case "pdf":
      yield* extractPdfSegments(
        params.filePath,
        params.fileSizeBytes,
        params.stats,
        params.signal
      );
      break;
    case "docx":
      yield* extractDocxSegments(
        params.filePath,
        params.fileSizeBytes,
        params.stats,
        params.signal
      );
      break;
    case "csv":
      yield* extractCsvSegments(params.filePath, params.stats, params.signal);
      break;
    case "txt":
      yield* extractTxtSegments(params.filePath, params.stats, params.signal);
      break;
  }
}

import fs from "node:fs/promises";
import { parentPort } from "node:worker_threads";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { cleanExtractedText, countWords } from "./textCleaner.js";

const DOCX_SEGMENT_CHAR_LIMIT = 64_000;

export interface ExtractedWorkerSegment {
  text: string;
  wordCount: number;
  pageNumber?: number;
  sectionTitle?: string;
}

type WorkerRequest =
  | {
      id: number;
      type: "init";
      filePath: string;
      fileType: "pdf" | "docx";
    }
  | {
      id: number;
      type: "nextPdfBatch";
      startPage: number;
      endPage: number;
    }
  | {
      id: number;
      type: "nextDocxBatch";
      batchIndex: number;
      batchSize: number;
    }
  | {
      id: number;
      type: "close";
    };

type WorkerResponse =
  | {
      id: number;
      type: "ready";
      totalPages?: number;
      totalSegments?: number;
    }
  | {
      id: number;
      type: "batch";
      segments: ExtractedWorkerSegment[];
    }
  | {
      id: number;
      type: "closed";
    }
  | {
      id: number;
      type: "error";
      message: string;
    };

function sliceCleanedTextIntoSegments(
  text: string,
  sectionTitle: string
): ExtractedWorkerSegment[] {
  if (!text) return [];
  if (text.length <= DOCX_SEGMENT_CHAR_LIMIT) {
    return [{ text, wordCount: countWords(text), sectionTitle }];
  }

  const segments: ExtractedWorkerSegment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    let end = Math.min(text.length, cursor + DOCX_SEGMENT_CHAR_LIMIT);
    if (end < text.length) {
      const minBreak = cursor + Math.floor(DOCX_SEGMENT_CHAR_LIMIT * 0.5);
      const paragraphBreak = text.lastIndexOf("\n\n", end);
      const lineBreak = paragraphBreak >= minBreak ? paragraphBreak : text.lastIndexOf("\n", end);
      const spaceBreak = lineBreak >= minBreak ? lineBreak : text.lastIndexOf(" ", end);
      if (spaceBreak >= minBreak) {
        end = spaceBreak;
      }
    }

    const slice = text.slice(cursor, end).trim();
    if (slice.length > 0) {
      segments.push({
        text: slice,
        wordCount: countWords(slice),
        sectionTitle,
      });
    }
    cursor = end;
    while (cursor < text.length && /\s/.test(text[cursor]!)) {
      cursor += 1;
    }
  }

  return segments;
}

if (!parentPort) {
  throw new Error("documentExtractWorker must be run inside a worker thread.");
}

const port = parentPort;
let pdfParser: PDFParse | null = null;
let docxSegments: ExtractedWorkerSegment[] = [];

async function cleanupResources(): Promise<void> {
  docxSegments = [];
  if (pdfParser) {
    const parser = pdfParser;
    pdfParser = null;
    await parser.destroy().catch(() => {});
  }
}

function sendResponse(response: WorkerResponse): void {
  port.postMessage(response);
}

port.on("message", async (req: WorkerRequest) => {
  try {
    switch (req.type) {
      case "init": {
        await cleanupResources();

        if (req.fileType === "pdf") {
          const buffer = await fs.readFile(req.filePath);
          pdfParser = new PDFParse({ data: buffer });
          const info = await pdfParser.getInfo();
          const totalPages = Math.max(1, info.total || 1);
          sendResponse({ id: req.id, type: "ready", totalPages });
        } else {
          const result = await mammoth.extractRawText({ path: req.filePath });
          const cleaned = cleanExtractedText(result.value || "");
          docxSegments = sliceCleanedTextIntoSegments(cleaned, "Document Body");
          sendResponse({
            id: req.id,
            type: "ready",
            totalSegments: docxSegments.length,
          });
        }
        break;
      }

      case "nextPdfBatch": {
        if (!pdfParser) {
          throw new Error("PDF parser is not initialized.");
        }
        const batchResult = await pdfParser.getText({
          first: req.startPage,
          last: req.endPage,
        });
        const segments: ExtractedWorkerSegment[] = [];
        for (const page of batchResult.pages) {
          const cleaned = cleanExtractedText(page.text);
          if (cleaned.length > 0) {
            segments.push({
              text: cleaned,
              wordCount: countWords(cleaned),
              pageNumber: page.num,
            });
          }
        }
        sendResponse({ id: req.id, type: "batch", segments });
        break;
      }

      case "nextDocxBatch": {
        const start = req.batchIndex * req.batchSize;
        const segments = docxSegments.slice(start, start + req.batchSize);
        sendResponse({ id: req.id, type: "batch", segments });
        break;
      }

      case "close": {
        await cleanupResources();
        sendResponse({ id: req.id, type: "closed" });
        port.close();
        break;
      }
    }
  } catch (error) {
    await cleanupResources();
    sendResponse({
      id: req.id,
      type: "error",
      message:
        error instanceof Error ? error.message : "Document extraction worker failed",
    });
  }
});

export const DOCUMENT_INGESTION_QUEUE = "document-ingestion";

export interface DocumentIngestionJobData {
  documentId: string;
  ownerId: string;
}

export type BullMQJobState =
  | "waiting"
  | "active"
  | "completed"
  | "failed"
  | "delayed";

export interface BullMQJobSummary {
  id: string;
  name: string;
  state: string;
  data: DocumentIngestionJobData;
  progress: string | boolean | number | object;
  attemptsMade: number;
  failedReason?: string;
  timestamp: number;
  processedOn?: number;
  finishedOn?: number;
}

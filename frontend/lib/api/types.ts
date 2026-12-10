export type DocStatus = "uploaded" | "processing" | "ready" | "failed";
export type DocType = "pdf" | "docx" | "csv" | "txt";
export type ProcessingStage =
  | "extracting"
  | "chunking"
  | "embedding"
  | "indexing";

export interface User {
  id: string;
  name: string;
  email: string;
  role?: "user" | "admin";
}

export interface AuthResponse {
  user: User;
  accessToken: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  type: DocType;
  sizeBytes: number;
  status: DocStatus;
  stage?: ProcessingStage;
  progress?: number;
  chunkCount?: number;
  error?: string;
  createdAt: string;
}

export interface DocumentFilters {
  q?: string;
  type?: DocType | "all";
  status?: DocStatus | "all";
}

export interface Citation {
  index: number;
  documentId: string;
  documentName: string;
  page?: number;
  section?: string;
  chunkIndex: number;
  score: number;
  snippet: string;
  highlights?: Array<[number, number]>;
}

export interface RetrievalTraceStep {
  label: string;
  ms?: number;
  count?: number;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  createdAt: string;
  trace?: {
    steps: RetrievalTraceStep[];
  };
  feedback?: "up" | "down" | null;
}

export interface ChatSummary {
  id: string;
  title: string;
  updatedAt: string;
  documentIds?: string[];
}

export interface ApiErrorShape {
  code: string;
  message: string;
  fields?: Record<string, string>;
}

export interface CreateChatInput {
  title?: string;
  documentIds?: string[];
}

export interface UpdateChatInput {
  title?: string;
  documentIds?: string[];
  isPinned?: boolean;
  isArchived?: boolean;
}

export interface AskQuestionInput {
  question: string;
  documentIds?: string[];
}

export interface ChatSummaryDto {
  id: string;
  title: string;
  documentIds: string[];
  updatedAt: Date;
}

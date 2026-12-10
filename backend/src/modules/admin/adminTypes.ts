import type { BullMQJobState } from "../../infrastructure/queue/queueTypes.js";
import type { DocumentProcessingStatus, SupportedFileType } from "../../models/documentModel.js";

export interface PaginationQuery {
  page: number;
  limit: number;
  q?: string;
}

export interface AdminUsersQuery extends PaginationQuery {
  isActive?: boolean;
}

export interface AdminDocumentsQuery extends PaginationQuery {
  status?: DocumentProcessingStatus;
  fileType?: SupportedFileType;
}

export interface UpdateUserStatusInput {
  isActive: boolean;
  blockedReason?: string;
}

export interface AdminJobsQuery {
  state: BullMQJobState;
  start: number;
  end: number;
}

export interface AnalyticsQuery {
  days: number;
}

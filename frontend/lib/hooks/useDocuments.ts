"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  cancelDocument,
  deleteDocument,
  getDocuments,
  retryDocument,
  uploadDocuments,
} from "../api/documents";
import type { DocumentFilters, DocumentItem } from "../api/types";
import { useAuth } from "./useAuth";

export interface UploadFilesPayload {
  files: File[];
  onProgress?: (fileName: string, percent: number) => void;
}

export function useDocuments(filters?: DocumentFilters) {
  const queryClient = useQueryClient();
  const { user } = useAuth(false);
  const normalizedFilters: DocumentFilters = {
    q: filters?.q || "",
    type: filters?.type || "all",
    status: filters?.status || "all",
  };

  const query = useQuery<DocumentItem[]>({
    queryKey: ["documents", normalizedFilters],
    queryFn: () => getDocuments(normalizedFilters),
    enabled: Boolean(user),
    refetchInterval: (q) => {
      const items = q.state.data;
      if (!items) return false;
      const hasActiveProcessing = items.some(
        (doc) => doc.status === "processing"
      );
      return hasActiveProcessing ? 3000 : false;
    },
  });

  const invalidateDocuments = () =>
    queryClient.invalidateQueries({ queryKey: ["documents"] });

  const uploadMutation = useMutation({
    mutationFn: (payload: File[] | UploadFilesPayload) =>
      Array.isArray(payload)
        ? uploadDocuments(payload)
        : uploadDocuments(payload.files, payload.onProgress),
    onSuccess: invalidateDocuments,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteDocument(id),
    onSuccess: invalidateDocuments,
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => retryDocument(id),
    onSuccess: invalidateDocuments,
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelDocument(id),
    onSuccess: invalidateDocuments,
  });

  return {
    documents: query.data ?? [],
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    uploadMutation,
    deleteMutation,
    retryMutation,
    cancelMutation,
  };
}

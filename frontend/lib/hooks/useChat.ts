"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createChat,
  deleteChat,
  getChatMessages,
  getChats,
  renameChat,
} from "../api/chats";
import type { ChatSummary, Message } from "../api/types";
import { useAuth } from "./useAuth";

export function useChats() {
  const queryClient = useQueryClient();
  const { user } = useAuth(false);

  const chatsQuery = useQuery<ChatSummary[]>({
    queryKey: ["chats"],
    queryFn: getChats,
    enabled: Boolean(user),
  });

  const createChatMutation = useMutation({
    mutationFn: createChat,
    onSuccess: (created) => {
      queryClient.setQueryData<ChatSummary[]>(["chats"], (prev = []) => [
        created,
        ...prev,
      ]);
    },
  });

  const renameChatMutation = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      renameChat(id, title),
    onSuccess: (updated) => {
      queryClient.setQueryData<ChatSummary[]>(["chats"], (prev = []) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
    },
  });

  const deleteChatMutation = useMutation({
    mutationFn: (id: string) => deleteChat(id),
    onSuccess: (_data, id) => {
      queryClient.setQueryData<ChatSummary[]>(["chats"], (prev = []) =>
        prev.filter((c) => c.id !== id)
      );
      queryClient.removeQueries({ queryKey: ["messages", id] });
    },
  });

  return {
    chats: chatsQuery.data ?? [],
    isLoading: chatsQuery.isLoading,
    createChatMutation,
    renameChatMutation,
    deleteChatMutation,
  };
}

export function useChatMessages(chatId?: string) {
  const { user } = useAuth(false);

  return useQuery<Message[]>({
    queryKey: ["messages", chatId],
    queryFn: () => getChatMessages(chatId as string),
    enabled: Boolean(user && chatId),
  });
}

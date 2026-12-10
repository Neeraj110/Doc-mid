"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { askQuestionStream } from "../api/chats";
import type { Citation, Message, RetrievalTraceStep } from "../api/types";

interface StreamingState {
  streaming: boolean;
  assistantMessageId: string | null;
  streamedText: string;
  citations: Citation[];
  trace: RetrievalTraceStep[];
  error: string | null;
  completionAnnouncement: string;
}

const INITIAL_STATE: StreamingState = {
  streaming: false,
  assistantMessageId: null,
  streamedText: "",
  citations: [],
  trace: [],
  error: null,
  completionAnnouncement: "",
};

export function useStreamAnswer(chatId: string) {
  const queryClient = useQueryClient();
  const abortControllerRef = useRef<AbortController | null>(null);
  const [state, setState] = useState<StreamingState>(INITIAL_STATE);

  const stopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setState((prev) => ({
      ...prev,
      streaming: false,
      completionAnnouncement: "Response generation stopped.",
    }));
  }, []);

  const sendQuestion = useCallback(
    async (question: string, documentIds?: string[]) => {
      const trimmed = question.trim();
      if (!trimmed || state.streaming) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const tempUserId = `temp_u_${Date.now()}`;
      const tempAssistantId = `temp_a_${Date.now()}`;

      // Optimistic user message + placeholder assistant message
      queryClient.setQueryData<Message[]>(["messages", chatId], (prev = []) => [
        ...prev,
        {
          id: tempUserId,
          role: "user",
          content: trimmed,
          createdAt: new Date().toISOString(),
        },
        {
          id: tempAssistantId,
          role: "assistant",
          content: "",
          citations: [],
          createdAt: new Date().toISOString(),
        },
      ]);

      setState({
        streaming: true,
        assistantMessageId: tempAssistantId,
        streamedText: "",
        citations: [],
        trace: [],
        error: null,
        completionAnnouncement: "",
      });

      let fullText = "";
      let latestCitations: Citation[] = [];
      let latestTrace: RetrievalTraceStep[] = [];

      try {
        await askQuestionStream(
          chatId,
          { question: trimmed, documentIds },
          {
            onToken: (text) => {
              fullText += text;
              setState((prev) => ({ ...prev, streamedText: fullText }));
              queryClient.setQueryData<Message[]>(
                ["messages", chatId],
                (prev = []) =>
                  prev.map((m) =>
                    m.id === tempAssistantId ? { ...m, content: fullText } : m
                  )
              );
            },
            onCitations: (citations) => {
              latestCitations = citations;
              setState((prev) => ({ ...prev, citations }));
              queryClient.setQueryData<Message[]>(
                ["messages", chatId],
                (prev = []) =>
                  prev.map((m) =>
                    m.id === tempAssistantId ? { ...m, citations } : m
                  )
              );
            },
            onTrace: (steps) => {
              latestTrace = steps;
              setState((prev) => ({ ...prev, trace: steps }));
              queryClient.setQueryData<Message[]>(
                ["messages", chatId],
                (prev = []) =>
                  prev.map((m) =>
                    m.id === tempAssistantId
                      ? { ...m, trace: { steps } }
                      : m
                  )
              );
            },
            onDone: (messageId) => {
              queryClient.setQueryData<Message[]>(
                ["messages", chatId],
                (prev = []) =>
                  prev.map((m) =>
                    m.id === tempAssistantId
                      ? {
                          ...m,
                          id: messageId,
                          content: fullText,
                          citations: latestCitations,
                          trace:
                            latestTrace.length > 0
                              ? { steps: latestTrace }
                              : undefined,
                        }
                      : m
                  )
              );
              setState((prev) => ({
                ...prev,
                streaming: false,
                assistantMessageId: null,
                completionAnnouncement: `Answer completed with ${latestCitations.length} sources.`,
              }));
              void queryClient.invalidateQueries({
                queryKey: ["messages", chatId],
              });
              void queryClient.invalidateQueries({ queryKey: ["chats"] });
            },
            onError: (err) => {
              setState((prev) => ({
                ...prev,
                streaming: false,
                error: err.message,
                completionAnnouncement: `Error: ${err.message}`,
              }));
            },
          },
          controller.signal
        );
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          const message =
            err instanceof Error ? err.message : "Failed to stream answer";
          setState((prev) => ({
            ...prev,
            streaming: false,
            error: message,
            completionAnnouncement: `Error: ${message}`,
          }));
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [chatId, queryClient, state.streaming]
  );

  return {
    ...state,
    sendQuestion,
    stopStreaming,
  };
}

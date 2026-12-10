import {
  apiFetch,
  getAccessToken,
  getApiUrl,
  refreshAccessToken,
} from "./client";
import type { ChatSummary, Citation, Message, RetrievalTraceStep } from "./types";

export interface StreamHandlers {
  onToken: (text: string) => void;
  onCitations: (citations: Citation[]) => void;
  onTrace: (steps: RetrievalTraceStep[]) => void;
  onDone: (messageId: string) => void;
  onError: (error: { code: string; message: string }) => void;
}

export async function getChats(): Promise<ChatSummary[]> {
  return apiFetch<ChatSummary[]>("/chats");
}

export async function createChat(): Promise<ChatSummary> {
  return apiFetch<ChatSummary>("/chats", { method: "POST" });
}

export async function renameChat(
  id: string,
  title: string
): Promise<ChatSummary> {
  return apiFetch<ChatSummary>(`/chats/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export async function deleteChat(id: string): Promise<void> {
  await apiFetch<null>(`/chats/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function getChatMessages(chatId: string): Promise<Message[]> {
  return apiFetch<Message[]>(`/chats/${encodeURIComponent(chatId)}/messages`);
}

export async function submitMessageFeedback(
  chatId: string,
  messageId: string,
  rating: "up" | "down" | null
): Promise<{ messageId: string; feedback: "up" | "down" | null }> {
  return apiFetch<{ messageId: string; feedback: "up" | "down" | null }>(
    `/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/feedback`,
    {
      method: "PATCH",
      body: JSON.stringify({ rating }),
    }
  );
}

function dispatchSseEvent(
  eventType: string,
  rawData: string,
  handlers: StreamHandlers
): void {
  if (!rawData) return;

  try {
    const data = JSON.parse(rawData) as Record<string, unknown>;
    if (eventType === "token" && typeof data.text === "string") {
      handlers.onToken(data.text);
    } else if (eventType === "citations" && Array.isArray(data.citations)) {
      handlers.onCitations(data.citations as Citation[]);
    } else if (eventType === "trace" && Array.isArray(data.steps)) {
      handlers.onTrace(data.steps as RetrievalTraceStep[]);
    } else if (eventType === "done" && typeof data.messageId === "string") {
      handlers.onDone(data.messageId);
    } else if (eventType === "error") {
      handlers.onError({
        code: typeof data.code === "string" ? data.code : "STREAM_ERROR",
        message:
          typeof data.message === "string"
            ? data.message
            : "Failed to generate answer",
      });
    }
  } catch {
    // Ignore malformed partial JSON frames
  }
}

export async function askQuestionStream(
  chatId: string,
  payload: { question: string; documentIds?: string[] },
  handlers: StreamHandlers,
  signal?: AbortSignal
): Promise<void> {
  if (!getAccessToken()) {
    await refreshAccessToken();
  }

  const doFetch = async (token: string | null) =>
    fetch(getApiUrl(`/chats/${encodeURIComponent(chatId)}/ask`), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      credentials: "include",
      signal,
    });

  let res = await doFetch(getAccessToken());
  if (res.status === 401) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      res = await doFetch(nextToken);
    }
  }

  if (!res.ok || !res.body) {
    let errorMessage = res.statusText || "Failed to stream answer";
    try {
      const json = (await res.json()) as { message?: string };
      if (json?.message) errorMessage = json.message;
    } catch {
      // Ignore non-JSON error body
    }
    handlers.onError({
      code: `HTTP_${res.status}`,
      message: errorMessage,
    });
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      let eventName = "message";
      const dataLines: string[] = [];

      for (const line of frame.split(/\r?\n/)) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length > 0) {
        dispatchSseEvent(eventName, dataLines.join("\n"), handlers);
      }
    }
  }
}

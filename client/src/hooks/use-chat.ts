import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useCallback, useRef } from "react";
import { api, buildUrl } from "@shared/routes";
import type { Conversation, Message } from "@shared/schema";

// Types extracted from api schema definition
export type ConversationWithMessages = Conversation & { messages: Message[] };

export function useConversations() {
  return useQuery({
    queryKey: [api.conversations.list.path],
    queryFn: async () => {
      const res = await fetch(api.conversations.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch conversations");
      return res.json() as Promise<Conversation[]>;
    },
  });
}

export function useConversation(id: number | null) {
  return useQuery({
    queryKey: [api.conversations.get.path, id],
    queryFn: async () => {
      if (!id) return null;
      const url = buildUrl(api.conversations.get.path, { id });
      const res = await fetch(url, { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch conversation");
      return res.json() as Promise<ConversationWithMessages>;
    },
    enabled: id !== null,
  });
}

export function useCreateConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (title?: string) => {
      const res = await fetch(api.conversations.create.path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to create conversation");
      return res.json() as Promise<Conversation>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.conversations.list.path] });
    },
  });
}

export function useDeleteConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.conversations.delete.path, { id });
      const res = await fetch(url, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete conversation");
    },
    onSuccess: (_, deletedId) => {
      queryClient.invalidateQueries({ queryKey: [api.conversations.list.path] });
      queryClient.removeQueries({ queryKey: [api.conversations.get.path, deletedId] });
    },
  });
}

// Custom hook for handling SSE text streaming with smooth character-by-character reveal
export function useTextStream() {
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const queryClient = useQueryClient();
  const pendingCharsRef = useRef("");
  const displayedRef = useRef("");
  const rafRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  const startReveal = useCallback((setText: (fn: (prev: string) => string) => void) => {
    if (rafRef.current !== null) return;

    const CHARS_PER_FRAME = 3;
    let lastTime = 0;
    const FRAME_INTERVAL = 16;

    const tick = (now: number) => {
      if (now - lastTime < FRAME_INTERVAL) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      lastTime = now;

      if (pendingCharsRef.current.length > 0) {
        const batch = pendingCharsRef.current.slice(0, CHARS_PER_FRAME);
        pendingCharsRef.current = pendingCharsRef.current.slice(CHARS_PER_FRAME);
        displayedRef.current += batch;
        setText(() => displayedRef.current);
      }

      if (pendingCharsRef.current.length > 0 || !doneRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const streamMessage = useCallback(async (conversationId: number, content: string) => {
    setIsStreaming(true);
    setStreamedText("");
    pendingCharsRef.current = "";
    displayedRef.current = "";
    doneRef.current = false;
    
    try {
      const url = buildUrl(api.conversations.sendTextMessage.path, { id: conversationId });
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
        credentials: "include",
      });

      if (!response.ok) throw new Error("Failed to send message");
      
      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";

      startReveal(setStreamedText);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const dataStr = line.slice(6);
          if (!dataStr.trim()) continue;

          try {
            const data = JSON.parse(dataStr);
            if (data.content) {
              pendingCharsRef.current += data.content;
            }
            if (data.title) {
              queryClient.invalidateQueries({ queryKey: [api.conversations.list.path] });
              queryClient.invalidateQueries({ queryKey: [api.conversations.get.path, conversationId] });
            }
            if (data.done) {
              break;
            }
            if (data.error) {
              throw new Error(data.error);
            }
          } catch (e) {
            console.error("Failed to parse SSE chunk", e);
          }
        }
      }

      doneRef.current = true;

      await new Promise<void>((resolve) => {
        const waitForDrain = () => {
          if (pendingCharsRef.current.length === 0) {
            resolve();
          } else {
            setTimeout(waitForDrain, 50);
          }
        };
        waitForDrain();
      });

    } finally {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setIsStreaming(false);
      setStreamedText("");
      pendingCharsRef.current = "";
      displayedRef.current = "";
      queryClient.invalidateQueries({ queryKey: [api.conversations.get.path, conversationId] });
    }
  }, [queryClient, startReveal]);

  return { streamMessage, isStreaming, streamedText };
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Lightbulb } from "lucide-react";
import { ChatMarkdown } from "@/components/chat-markdown";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import type { GitContext } from "@/lib/validators/chat";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ConceptIntuitionFabProps {
  gitContext: GitContext;
  isSignedIn: boolean;
  chatLimit?: number;
  chatUsed?: number;
  onChatSent?: () => void;
}

function ConceptIntuitionDrawer({
  open,
  onClose,
  gitContext,
  chatLimit,
  chatUsed,
  onChatSent,
}: {
  open: boolean;
  onClose: () => void;
  gitContext: GitContext;
  chatLimit?: number;
  chatUsed?: number;
  onChatSent?: () => void;
}) {
  const [mode, setMode] = useState<"git" | "general">("git");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const atChatLimit =
    chatLimit !== undefined && chatUsed !== undefined && chatUsed >= chatLimit;

  const sendMessage = async () => {
    const trimmed = input.trim();
    if (!trimmed || loading || atChatLimit) {
      return;
    }

    setLoading(true);
    setError(null);
    setInput("");
    setMessages((prev) => [
      ...prev,
      { role: "user", content: trimmed },
      { role: "assistant", content: "" },
    ]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          message: trimmed,
          conversationId,
          gitContext: mode === "git" ? gitContext : undefined,
        }),
      });

      const contentType = response.headers.get("content-type") ?? "";

      if (!response.ok) {
        setMessages((prev) => prev.slice(0, -1));
        if (response.status === 401) {
          throw new Error("Please sign in to use chat");
        }
        if (contentType.includes("application/json")) {
          const data = (await response.json()) as {
            error?: string;
            code?: string;
          };
          if (response.status === 429 || data.code === "daily_limit_reached") {
            throw new Error("Daily chat limit reached. Try again tomorrow.");
          }
          throw new Error(data.error ?? "Chat failed");
        }
        throw new Error("Chat failed");
      }

      if (!response.body) {
        throw new Error("No response stream");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith("data: ")) {
            continue;
          }

          type StreamEvent =
            | { type: "conversation"; conversationId?: string }
            | { type: "delta"; text?: string }
            | { type: "done"; reply?: string }
            | { type: "error"; error?: string };

          const data = JSON.parse(line.slice(6)) as StreamEvent;

          switch (data.type) {
            case "conversation":
              if (data.conversationId) {
                setConversationId(data.conversationId);
              }
              break;
            case "delta":
              if (data.text) {
                setMessages((prev) => {
                  const next = [...prev];
                  const last = next[next.length - 1];
                  if (last?.role === "assistant") {
                    next[next.length - 1] = {
                      ...last,
                      content: last.content + data.text,
                    };
                  }
                  return next;
                });
              }
              break;
            case "done":
              if (data.reply) {
                setMessages((prev) => {
                  const next = [...prev];
                  const last = next[next.length - 1];
                  if (last?.role === "assistant") {
                    next[next.length - 1] = {
                      ...last,
                      content: data.reply ?? "",
                    };
                  }
                  return next;
                });
              }
              break;
            case "error":
              throw new Error(data.error ?? "Chat stream failed");
            default: {
              const unknownType: never = data;
              void unknownType;
            }
          }
        }
      }

      onChatSent?.();
    } catch (err) {
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "assistant" && last.content.length === 0) {
          return prev.slice(0, -1);
        }
        return prev;
      });
      setError(err instanceof Error ? err.message : "Chat failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={(next) => !next && onClose()}>
      <DrawerContent
        title="Concept intuition"
        description={
          chatLimit !== undefined && chatUsed !== undefined
            ? `${chatUsed}/${chatLimit} messages today`
            : undefined
        }
        className="w-[min(28rem,100vw)]"
      >
        <Segmented
          label="Chat mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "git", label: "Git tutor" },
            { value: "general", label: "General" },
          ]}
          className="w-fit shrink-0"
        />

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
          {messages.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Ask about Git commands, merge shapes or what to try next in the
              sandbox.
            </p>
          ) : null}
          {messages.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={cn(
                "max-w-[85%] rounded-xl border border-card-edge px-4 py-3 text-sm",
                message.role === "user" && "ml-auto bg-muted",
              )}
            >
              {message.role === "assistant" ? (
                message.content ? (
                  <ChatMarkdown content={message.content} />
                ) : loading ? (
                  <span className="text-muted-foreground">Thinking…</span>
                ) : null
              ) : (
                message.content
              )}
            </div>
          ))}
          <div ref={messagesEndRef} />
          {error ? (
            <p role="alert" className="text-xs text-red-700 dark:text-red-400">
              {error}
            </p>
          ) : null}
        </div>

        <div className="shrink-0">
          {atChatLimit ? (
            <p className="mb-3 text-xs text-red-700 dark:text-red-400">
              Daily chat limit reached. Upgrade to Pro for more messages.
            </p>
          ) : null}
          <div className="flex gap-2">
            <Input
              aria-label="Your question"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder={
                atChatLimit
                  ? "Daily limit reached"
                  : "Ask about what just happened…"
              }
              disabled={atChatLimit}
            />
            <Button
              type="button"
              onClick={() => void sendMessage()}
              disabled={loading || !input.trim() || atChatLimit}
            >
              Send
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export function ConceptIntuitionFab({
  gitContext,
  isSignedIn,
  chatLimit,
  chatUsed,
  onChatSent,
}: ConceptIntuitionFabProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          if (!isSignedIn) {
            window.location.href = "/sign-in";
            return;
          }
          setOpen(true);
        }}
        aria-label="Ask the AI tutor"
        className="fixed right-4 bottom-4 z-40 bg-background/80 backdrop-blur-md"
      >
        <Lightbulb aria-hidden="true" />
        Ask
      </Button>

      <ConceptIntuitionDrawer
        open={open}
        onClose={() => setOpen(false)}
        gitContext={gitContext}
        chatLimit={chatLimit}
        chatUsed={chatUsed}
        onChatSent={onChatSent}
      />
    </>
  );
}

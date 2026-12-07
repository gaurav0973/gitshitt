"use client";

import React, { useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";

export interface TerminalOutput {
  type: "command" | "success" | "error" | "info";
  text: string;
  timestamp: number;
}

export interface TerminalProps {
  onCommand: (command: string) => Promise<TerminalOutput>;
  placeholder?: string;
  helpText?: string;
  fontSize?: number;
  refocusOnEnter?: boolean;
}

// The terminal stays dark in both themes, so these do not change
const TERMINAL_COLORS = {
  command: "#4ade80",
  error: "#f87171",
  info: "#facc15",
  branch: "#c084fc",
  hash: "#fde047",
  message: "#f5f5f5",
  muted: "#a3a3a3",
  body: "#e5e5e5",
  merge: "#86efac",
} as const;

function colorizeOutputLine(
  text: string,
  type: TerminalOutput["type"],
): React.ReactNode {
  switch (type) {
    case "command":
      return <span style={{ color: TERMINAL_COLORS.command }}>{text}</span>;
    case "error":
      return <span style={{ color: TERMINAL_COLORS.error }}>{text}</span>;
    case "info":
      return <span style={{ color: TERMINAL_COLORS.info }}>{text}</span>;
    case "success":
      break;
    default: {
      const _exhaustive: never = type;
      return _exhaustive;
    }
  }

  const commitMatch = text.match(/^\[([^\s\]]+)\s+([A-Fa-f0-9]+)\]\s+(.*)$/);
  if (commitMatch) {
    const [, branch, hash, message] = commitMatch;
    return (
      <>
        <span style={{ color: TERMINAL_COLORS.muted }}>[</span>
        <span style={{ color: TERMINAL_COLORS.branch }}>{branch}</span>
        <span style={{ color: TERMINAL_COLORS.muted }}> </span>
        <span style={{ color: TERMINAL_COLORS.hash }}>{hash}</span>
        <span style={{ color: TERMINAL_COLORS.muted }}>] </span>
        <span style={{ color: TERMINAL_COLORS.message }}>{message}</span>
      </>
    );
  }

  if (text.startsWith("Merge ") || text.startsWith("Merged ")) {
    return (
      <span style={{ color: TERMINAL_COLORS.merge }}>
        {highlightQuoted(text)}
      </span>
    );
  }

  if (text.startsWith("Fast-forward merged ")) {
    return (
      <span style={{ color: TERMINAL_COLORS.merge }}>
        {highlightQuoted(text)}
      </span>
    );
  }

  return (
    <span style={{ color: TERMINAL_COLORS.body }}>{highlightQuoted(text)}</span>
  );
}

function highlightQuoted(text: string): React.ReactNode {
  const parts = text.split(/('[^']*')/g);
  if (parts.length === 1) return text;

  return parts.map((part, index) =>
    part.startsWith("'") && part.endsWith("'") ? (
      <span
        // biome-ignore lint/suspicious/noArrayIndexKey: output never reorders
        key={`${part}-${index}`}
        style={{ color: TERMINAL_COLORS.branch }}
      >
        {part}
      </span>
    ) : (
      <span
        // biome-ignore lint/suspicious/noArrayIndexKey: output never reorders
        key={`${part}-${index}`}
      >
        {part}
      </span>
    ),
  );
}

function renderOutputText(text: string, type: TerminalOutput["type"]) {
  const lines = text.split("\n");
  if (lines.length === 1) {
    return colorizeOutputLine(text, type);
  }

  return lines.map((line, index) => (
    <div
      // biome-ignore lint/suspicious/noArrayIndexKey: output never reorders
      key={`${line}-${index}`}
    >
      {colorizeOutputLine(line, type)}
    </div>
  ));
}

export const TerminalComponent = React.forwardRef<
  TerminalHandle,
  TerminalProps
>(
  (
    {
      onCommand,
      placeholder = "git status",
      helpText = "Type real git commands in this sandbox.",
      fontSize = 14,
      refocusOnEnter = true,
    },
    ref,
  ) => {
    const [history, setHistory] = React.useState<TerminalOutput[]>([]);
    const [currentCommand, setCurrentCommand] = React.useState("");
    const [commandHistory, setCommandHistory] = React.useState<string[]>([]);
    const [historyIndex, setHistoryIndex] = React.useState<number>(-1);
    const [isLoading, setIsLoading] = React.useState(false);
    const historyEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
      historyEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [history]);

    React.useImperativeHandle(ref, () => ({
      clearHistory: () => setHistory([]),
      addOutput: (output: TerminalOutput) => {
        setHistory((prev) => [...prev, output]);
      },
      focus: () => inputRef.current?.focus(),
      setInput: (value: string) => setCurrentCommand(value),
      executeCurrentInput: () => {
        if (currentCommand.trim() && !isLoading) {
          handleCommandSubmit(
            new Event("submit") as unknown as React.FormEvent,
          );
        }
      },
    }));

    const handleCommandSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!currentCommand.trim() || isLoading) return;

      const command = currentCommand.trim();

      setHistory((prev) => [
        ...prev,
        { type: "command", text: `$ ${command}`, timestamp: Date.now() },
      ]);

      setCommandHistory((prev) => [...prev, command]);
      setHistoryIndex(-1);
      setCurrentCommand("");

      if (command === "clear") {
        setHistory([]);
        return;
      }

      setIsLoading(true);
      try {
        const output = await onCommand(command);
        setHistory((prev) => [...prev, output]);
      } catch (err) {
        setHistory((prev) => [
          ...prev,
          {
            type: "error",
            text: err instanceof Error ? err.message : "Unknown error",
            timestamp: Date.now(),
          },
        ]);
      } finally {
        setIsLoading(false);
        if (refocusOnEnter) {
          requestAnimationFrame(() => inputRef.current?.focus());
        }
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        if (commandHistory.length === 0) return;
        const newIndex =
          historyIndex === -1 ? commandHistory.length - 1 : historyIndex - 1;
        if (newIndex >= 0) {
          setHistoryIndex(newIndex);
          setCurrentCommand(commandHistory[newIndex]);
        }
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (historyIndex === -1) return;
        const newIndex = historyIndex + 1;
        if (newIndex >= commandHistory.length) {
          setHistoryIndex(-1);
          setCurrentCommand("");
        } else {
          setHistoryIndex(newIndex);
          setCurrentCommand(commandHistory[newIndex]);
        }
      }

      if (e.key === "Tab") {
        e.preventDefault();
      }
    };

    return (
      <div className="flex h-full flex-col overflow-hidden rounded-xl border border-card-edge-hover bg-neutral-950">
        <p className="border-b border-white/10 px-4 py-2 text-xs text-neutral-400">
          Terminal
        </p>

        <div className="flex min-h-0 flex-1 flex-col text-neutral-200">
          <div className="flex-1 space-y-1.5 overflow-y-auto px-4 py-3">
            {helpText && history.length === 0 && (
              <p className="text-sm leading-relaxed text-neutral-400">
                {helpText}
              </p>
            )}
            {history.map((item, index) => (
              <div
                key={`${item.timestamp}-${index}`}
                className="whitespace-pre-wrap font-mono leading-relaxed"
                style={{ fontSize }}
              >
                {renderOutputText(item.text, item.type)}
              </div>
            ))}
            <div ref={historyEndRef} />
          </div>

          <form
            onSubmit={handleCommandSubmit}
            className="flex items-center gap-2 border-t border-white/10 px-3 py-2.5"
          >
            <span className="font-mono text-sm font-semibold text-green-400">
              $
            </span>
            <input
              ref={inputRef}
              type="text"
              aria-label="Git command"
              value={currentCommand}
              onChange={(e) => setCurrentCommand(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              disabled={isLoading}
              className="min-w-0 flex-1 rounded-md border border-white/10 bg-black px-3 py-2 font-mono text-sm text-white outline-none placeholder:text-neutral-500 focus-visible:border-white/30 disabled:opacity-50"
              style={{ fontSize }}
              // biome-ignore lint/a11y/noAutofocus: terminal should focus on load
              autoFocus
            />
            <Button
              type="submit"
              size="sm"
              disabled={isLoading || !currentCommand.trim()}
              className="bg-neutral-200 text-neutral-900 hover:bg-white"
            >
              {isLoading ? "..." : "Enter"}
            </Button>
          </form>
        </div>
      </div>
    );
  },
);

TerminalComponent.displayName = "TerminalComponent";

export interface TerminalHandle {
  clearHistory: () => void;
  addOutput: (output: TerminalOutput) => void;
  focus: () => void;
  setInput?: (value: string) => void;
  executeCurrentInput?: () => void;
}

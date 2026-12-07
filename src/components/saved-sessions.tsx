"use client";

import { useEffect, useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";

interface SavedSessionSummary {
  id: string;
  name: string;
  updatedAt: string;
}

/** The Pro user's saved sessions, each with Open and Delete. */
export function SavedSessions({
  onOpen,
  confirmOpen = false,
}: {
  onOpen: (id: string) => void;
  /** Ask first, because opening would replace work on screen. */
  confirmOpen?: boolean;
}) {
  const [sessions, setSessions] = useState<SavedSessionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/sessions")
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = (await response.json()) as {
          sessions: SavedSessionSummary[];
        };
        setSessions(data.sessions);
      })
      .catch(() => setError("Could not load your sessions."));
  }, []);

  const remove = async (id: string) => {
    setError(null);
    const response = await fetch(`/api/sessions/${id}`, {
      method: "DELETE",
    }).catch(() => null);
    if (!response?.ok) {
      setError("Could not delete that session.");
      return;
    }
    setSessions((list) => list?.filter((item) => item.id !== id) ?? null);
  };

  return (
    <div>
      {error ? (
        <p
          role="alert"
          className="px-4 py-3 text-sm text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      ) : null}
      {sessions === null ? (
        error ? null : (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
        )
      ) : sessions.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          No saved sessions yet. Save one from the visualizer.
        </p>
      ) : (
        <ul className="divide-y divide-card-edge">
          {sessions.map((session) => (
            <li
              key={session.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium break-words">{session.name}</p>
                <p className="text-xs text-muted-foreground">
                  Updated {new Date(session.updatedAt).toLocaleDateString()}
                </p>
              </div>
              <div className="flex gap-2">
                <ConfirmButton
                  variant="outline"
                  size="sm"
                  needsConfirm={confirmOpen}
                  confirmLabel="Replace current work?"
                  onConfirm={() => onOpen(session.id)}
                >
                  Open
                </ConfirmButton>
                <ConfirmButton
                  variant="ghost"
                  size="sm"
                  confirmLabel="Really delete?"
                  onConfirm={() => void remove(session.id)}
                >
                  Delete
                </ConfirmButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

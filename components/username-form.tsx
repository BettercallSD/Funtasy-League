"use client";

import { useState, useTransition } from "react";
import { setUsername } from "@/lib/actions/user-actions";
import { CheckIcon } from "@/components/icons";

export function UsernameForm({ currentUsername }: { currentUsername: string | null }) {
  const [value, setValue] = useState(currentUsername ?? "");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    startTransition(async () => {
      try {
        await setUsername(value);
        setSaved(true);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : "Something went wrong.");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 flex flex-wrap items-center gap-2">
      <input
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Pick a username…"
        maxLength={20}
        className="bk-input w-52 px-3 py-2 text-sm"
      />
      <button
        type="submit"
        disabled={isPending || value.trim().length === 0}
        className="font-display border-bk-border-strong bg-bk-surface-elevated text-bk-text hover:bg-bk-surface-raised cursor-pointer rounded-lg border px-4 py-2 text-xs font-bold tracking-wide uppercase transition-colors disabled:opacity-40"
      >
        {currentUsername ? "Update" : "Save"}
      </button>
      {saved && (
        <span className="text-bk-serie-a flex items-center gap-1 text-xs font-medium">
          <CheckIcon className="h-3.5 w-3.5" />
          Saved
        </span>
      )}
      {error && <span className="text-bk-bundesliga text-xs font-medium">{error}</span>}
    </form>
  );
}

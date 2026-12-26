"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function JoinByCodeForm() {
  const [code, setCode] = useState("");
  const router = useRouter();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = code.trim();
        if (trimmed) router.push(`/join/${encodeURIComponent(trimmed)}`);
      }}
      className="bk-panel flex items-center gap-2.5 p-3"
    >
      <input
        type="text"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        placeholder="Have an invite code? Paste it here…"
        className="bk-input flex-1 px-3 py-2 text-sm"
      />
      <button
        type="submit"
        disabled={!code.trim()}
        className="font-display border-bk-border-strong bg-bk-surface-elevated text-bk-text hover:bg-bk-surface-raised shrink-0 cursor-pointer rounded-lg border px-4 py-2 text-xs font-bold tracking-wide uppercase transition-colors disabled:opacity-40"
      >
        Join
      </button>
    </form>
  );
}

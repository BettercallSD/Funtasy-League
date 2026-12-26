"use client";

import { useEffect, useState } from "react";
import { ClockIcon } from "@/components/icons";

function splitRemaining(ms: number) {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  return { days, hours, minutes, urgent: ms < 24 * 60 * 60 * 1000 };
}

// Starts at null (rendering nothing) and only computes the real value after
// mount, so server-rendered and first-client-render output always match.
export function CountdownBanner({ lockAt }: { lockAt: string }) {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const target = new Date(lockAt).getTime();
    function tick() {
      setRemaining(target - Date.now());
    }
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [lockAt]);

  if (remaining === null || remaining <= 0) return null;

  const { days, hours, minutes, urgent } = splitRemaining(remaining);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
        urgent ? "border-bk-bundesliga/35 bg-bk-bundesliga/10" : "border-bk-border bg-bk-surface"
      }`}
    >
      <div className="flex items-center gap-2">
        <ClockIcon
          className={`h-4 w-4 shrink-0 ${urgent ? "text-bk-bundesliga" : "text-bk-text-secondary"}`}
        />
        <span
          className={`text-xs font-semibold tracking-wide uppercase ${
            urgent ? "text-bk-bundesliga" : "text-bk-text-secondary"
          }`}
        >
          {urgent ? "Locking soon" : "Predictions close in"}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        {days > 0 && (
          <span className="bg-bk-surface-elevated border-bk-border font-display inline-flex items-baseline gap-0.5 rounded-md border px-2 py-1 text-sm font-bold tabular-nums">
            <span>{days}</span>
            <span className="text-bk-text-muted text-[10px] font-semibold uppercase">d</span>
          </span>
        )}
        <span className="bg-bk-surface-elevated border-bk-border font-display inline-flex items-baseline gap-0.5 rounded-md border px-2 py-1 text-sm font-bold tabular-nums">
          <span>{String(hours).padStart(2, "0")}</span>
          <span className="text-bk-text-muted text-[10px] font-semibold uppercase">h</span>
        </span>
        <span className="bg-bk-surface-elevated border-bk-border font-display inline-flex items-baseline gap-0.5 rounded-md border px-2 py-1 text-sm font-bold tabular-nums">
          <span>{String(minutes).padStart(2, "0")}</span>
          <span className="text-bk-text-muted text-[10px] font-semibold uppercase">m</span>
        </span>
      </div>
    </div>
  );
}

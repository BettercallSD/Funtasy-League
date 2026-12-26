import { ChevronDownIcon, TrophyIcon } from "@/components/icons";

// Shown right where users make their picks so the scoring rules aren't a
// mystery — CLAUDE.md's scoring table, rendered with this season's actual
// top-bracket/relegation counts.
export function PointsExplainer({
  topBracketSize,
  relegationSize,
}: {
  topBracketSize: number;
  relegationSize: number;
}) {
  const rows: Array<{ label: string; points: string; dot?: string; muted?: boolean }> = [
    { label: "Champion correct", points: "25", dot: "bg-bk-champion" },
    {
      label: `Top-bracket team (any order, top ${topBracketSize})`,
      points: "10 ea",
      dot: "bg-bk-ucl",
    },
    { label: "Exact league position (stacks)", points: "+5", dot: "bg-bk-text" },
    {
      label: `Relegated team (any order, bottom ${relegationSize})`,
      points: "10 ea",
      dot: "bg-bk-relegation",
    },
    { label: "Golden Boot", points: "20" },
    { label: "Most Assists", points: "20" },
    { label: "Young Player of the Season (U23)", points: "15" },
    { label: "Player of the Season", points: "25" },
    { label: "Surprise / Disappointing Team", points: "Hot take", muted: true },
  ];

  return (
    <details className="border-bk-border bg-bk-surface group overflow-hidden rounded-xl border">
      <summary className="hover:bg-bk-surface-raised flex cursor-pointer list-none items-center justify-between px-4 py-3 transition-colors">
        <span className="font-display text-bk-text flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
          <TrophyIcon className="text-bk-champion h-4 w-4" />
          Scoring system
        </span>
        <ChevronDownIcon className="text-bk-text-secondary h-4 w-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-bk-border border-t px-4 py-3">
        <div className="grid gap-1 sm:grid-cols-2 sm:gap-x-6">
          {rows.map((row) => (
            <div
              key={row.label}
              className="border-bk-border/60 flex items-center justify-between gap-2 border-b py-1.5 text-sm last:border-b-0 sm:last:border-b"
            >
              <span className="text-bk-text-secondary flex items-center gap-2 truncate text-xs sm:text-[13px]">
                {row.dot ? (
                  <span className={`h-2 w-2 shrink-0 rounded-full ${row.dot}`} />
                ) : (
                  <span className="bg-bk-border-strong h-1.5 w-1.5 shrink-0 rounded-full" />
                )}
                <span className="truncate">{row.label}</span>
              </span>
              <span
                className={`font-display shrink-0 text-sm font-bold tabular-nums ${
                  row.muted ? "text-bk-text-muted text-xs uppercase" : "text-bk-text"
                }`}
              >
                {row.points}
              </span>
            </div>
          ))}
        </div>
        <p className="text-bk-text-muted mt-3 text-xs">
          Tie-breaker: most <span className="text-bk-text-secondary font-medium">+5 exact</span>{" "}
          bonuses wins. Still level? You share the spot.
        </p>
      </div>
    </details>
  );
}

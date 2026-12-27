import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { utcDay } from "@/lib/rare/daily";
import { getMyDay } from "@/lib/rare/my-day";
import { puzzleNumber } from "@/lib/rare/scoring";
import { TIER_LABELS, type RarityTierName } from "@/lib/rare/scoring";

// 1080x1920 "story" image of the signed-in user's day, for sharing. Uses
// plain text rather than emoji — emoji in generated images need a font fetch.
const TIER_COLORS: Record<RarityTierName, string> = {
  LEGENDARY: "#facc15",
  DEEP_CUT: "#22c58b",
  RARE: "#3e7bfa",
  COMMON: "#94a3b8",
  CROWD: "#64748b",
};

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in to get your card" }, { status: 401 });
  }

  const date = utcDay();
  const prompts = await getMyDay(session.user.id, date);
  const points = prompts.reduce((sum, prompt) => sum + (prompt.answered?.reveal.points ?? 0), 0);
  const scored = prompts.some((prompt) => prompt.answered?.reveal.tier);

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        background: "#0a0e14",
        color: "#f1f5f9",
        padding: "110px 80px",
      }}
    >
      <div style={{ display: "flex", fontSize: 34, color: "#94a3b8", letterSpacing: 6 }}>
        FUNTASY LEAGUE
      </div>
      <div style={{ display: "flex", fontSize: 108, fontWeight: 700, marginTop: 20 }}>Worldie</div>
      <div
        style={{ display: "flex", fontSize: 38, color: "#94a3b8", marginTop: 10 }}
      >{`#${puzzleNumber(date)} · ${date}`}</div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 70, gap: 22 }}>
        {prompts.map((prompt, index) => {
          const tier = prompt.answered?.reveal.tier ?? null;
          return (
            <div
              key={prompt.id}
              style={{
                display: "flex",
                alignItems: "center",
                background: "#10151d",
                borderRadius: 24,
                padding: "26px 32px",
                borderLeft: `14px solid ${tier ? TIER_COLORS[tier] : "#1e2733"}`,
              }}
            >
              <div style={{ display: "flex", width: 60, fontSize: 36, color: "#64748b" }}>
                {index + 1}
              </div>
              <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                <div style={{ display: "flex", fontSize: 38, fontWeight: 700 }}>
                  {prompt.answered
                    ? prompt.answered.option.name
                    : prompt.skipped
                      ? "Skipped"
                      : "No shot taken"}
                </div>
                <div
                  style={{
                    display: "flex",
                    fontSize: 28,
                    marginTop: 6,
                    color: tier ? TIER_COLORS[tier] : "#64748b",
                  }}
                >
                  {tier
                    ? TIER_LABELS[tier]
                    : prompt.answered
                      ? "In the net"
                      : prompt.skipped
                        ? "Sitter missed"
                        : "Offside"}
                </div>
              </div>
              <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>
                {tier ? `+${prompt.answered?.reveal.points}` : ""}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: "flex", flex: 1 }} />
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 30, color: "#94a3b8" }}>
            {scored ? "Points so far" : "Rarity reveals at midnight UTC"}
          </div>
          <div style={{ display: "flex", fontSize: 150, fontWeight: 700, lineHeight: 1 }}>
            {scored ? points : "—"}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#94a3b8" }}>Can you find rarer?</div>
      </div>
    </div>,
    { width: 1080, height: 1920 },
  );
}

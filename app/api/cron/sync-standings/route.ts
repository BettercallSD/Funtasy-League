import { NextRequest, NextResponse } from "next/server";
import { syncAllActiveSeasons } from "@/lib/sync-standings";
import { syncPlayersForActiveSeasons } from "@/lib/sync-players";

// Standings alone take about two minutes under the API's rate limit.
export const maxDuration = 300;

// Vercel Cron calls this with `Authorization: Bearer <CRON_SECRET>` — reject
// anything else so this public URL can't be used to spam football-data.org
// or trigger a bulk projected-score recompute on demand.
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 500 });
  }

  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Standings first: the squad sync is slow, and if the run is cut off the
  // live tables must already be saved.
  const standingsResults = await syncAllActiveSeasons();
  const playerResults = await syncPlayersForActiveSeasons();
  return NextResponse.json({ playerResults, standingsResults });
}

import { NextRequest, NextResponse } from "next/server";
import { syncMatchesForActiveSeasons } from "@/lib/sync-matches";

export const maxDuration = 60;

// Separate from /api/cron/sync-standings so the slow, rate-limit-delayed
// standings/squad sync can't eat this one's time budget. Same Bearer auth.
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const matchResults = await syncMatchesForActiveSeasons();
  return NextResponse.json({ matchResults });
}

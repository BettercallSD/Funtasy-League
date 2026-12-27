// Builds lib/rare/fame.json: English Wikipedia pageviews (last 60 days) for
// every squad player, used to score how niche an answer is. Re-run after a
// squad sync: npx tsx scripts/build-fame.ts
import "dotenv/config";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const OUT = "lib/rare/fame.json";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function views(name: string): Promise<number> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: `${name} footballer`,
    gsrlimit: "1",
    prop: "pageviews",
    pvipdays: "60",
  });
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const response = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, {
      headers: { "User-Agent": "football-trivia-fame-script/1.0" },
    });
    if (response.ok) {
      const data = await response.json();
      const page = Object.values(data.query?.pages ?? {})[0] as
        { pageviews?: Record<string, number | null> } | undefined;
      return Object.values(page?.pageviews ?? {}).reduce<number>((sum, n) => sum + (n ?? 0), 0);
    }
    const wait = Number(response.headers.get("retry-after")) || 5 * (attempt + 1);
    await sleep(wait * 1000);
  }
  throw new Error(`Wikipedia kept refusing: ${name}`);
}

async function main() {
  const { prisma } = await import("../lib/prisma");
  const players = await prisma.player.findMany({
    where: { currentTeamId: { not: null } },
    select: { name: true, normalizedName: true },
  });
  await prisma.$disconnect();

  // Resumes: names already saved are not asked for again.
  const fame: Record<string, number> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
  const todo = players.filter((player) => fame[player.normalizedName] === undefined);
  const save = () => {
    const sorted = Object.entries(fame).sort(([a], [b]) => a.localeCompare(b));
    writeFileSync(OUT, `${JSON.stringify(Object.fromEntries(sorted))}\n`);
  };

  for (const [i, player] of todo.entries()) {
    fame[player.normalizedName] = await views(player.name);
    if (i % 50 === 0) {
      save();
      console.log(`${i}/${todo.length}`);
    }
    await sleep(120);
  }
  save();
  console.log(`saved ${Object.keys(fame).length}`);
}
main();

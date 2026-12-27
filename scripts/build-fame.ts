// Builds lib/rare/fame.json: English Wikipedia pageviews (last 60 days) for
// every squad player, used to score how niche an answer is. Re-run after a
// squad sync: npx tsx scripts/build-fame.ts
import "dotenv/config";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const OUT = "lib/rare/fame.json";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Page = {
  title: string;
  description?: string;
  pageviews?: Record<string, number | null>;
};

async function wiki(params: Record<string, string>) {
  const query = new URLSearchParams({ action: "query", format: "json", ...params });
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const response = await fetch(`https://en.wikipedia.org/w/api.php?${query}`, {
      headers: { "User-Agent": "football-trivia-fame-script/1.0" },
    });
    if (response.ok) return response.json();
    const wait = Number(response.headers.get("retry-after")) || 5 * (attempt + 1);
    await sleep(wait * 1000);
  }
  throw new Error("Wikipedia kept refusing");
}

const total = (page: Page) =>
  Object.values(page.pageviews ?? {}).reduce<number>((sum, n) => sum + (n ?? 0), 0);
const isFootballer = (page: Page) => /footbal|soccer|goalkeeper/i.test(page.description ?? "");

/** Up to 50 exact titles at once. Returns views only where the article is a footballer's. */
async function batchViews(names: string[]): Promise<Map<string, number>> {
  const pages = new Map<string, Page>();
  const renamed = new Map<string, string>();
  let more: Record<string, string> | undefined = {};
  while (more) {
    const data: {
      continue?: Record<string, string>;
      query?: {
        normalized?: { from: string; to: string }[];
        redirects?: { from: string; to: string }[];
        pages?: Record<string, Page>;
      };
    } = await wiki({
      titles: names.join("|"),
      redirects: "1",
      prop: "pageviews|description",
      pvipdays: "60",
      ...more,
    });
    for (const step of [...(data.query?.normalized ?? []), ...(data.query?.redirects ?? [])]) {
      renamed.set(step.from, step.to);
    }
    for (const page of Object.values(data.query?.pages ?? {})) {
      pages.set(page.title, { ...pages.get(page.title), ...page });
    }
    more = data.continue;
    await sleep(200);
  }
  const found = new Map<string, number>();
  for (const name of names) {
    let title = name;
    while (renamed.has(title)) title = renamed.get(title)!;
    const page = pages.get(title);
    if (page && isFootballer(page)) found.set(name, total(page));
  }
  return found;
}

/** One name at a time, for names whose title isn't the player's article. */
async function searchViews(name: string): Promise<number> {
  const data = await wiki({
    generator: "search",
    gsrsearch: `${name} footballer`,
    gsrlimit: "1",
    prop: "pageviews|description",
    pvipdays: "60",
  });
  const page = Object.values(data.query?.pages ?? {})[0] as Page | undefined;
  return page && isFootballer(page) ? total(page) : 0;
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
  // OneDrive can briefly lock the file, so a failed write is retried.
  const save = async () => {
    const sorted = Object.entries(fame).sort(([a], [b]) => a.localeCompare(b));
    const json = `${JSON.stringify(Object.fromEntries(sorted))}\n`;
    for (let attempt = 1; ; attempt += 1) {
      try {
        return writeFileSync(OUT, json);
      } catch (error) {
        if (attempt === 10) throw error;
        await sleep(1000 * attempt);
      }
    }
  };

  const misses: typeof todo = [];
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const found = await batchViews(batch.map((player) => player.name));
    for (const player of batch) {
      const n = found.get(player.name);
      if (n === undefined) misses.push(player);
      else fame[player.normalizedName] = n;
    }
    await save();
    console.log(`batch ${i + batch.length}/${todo.length}, ${misses.length} to search`);
  }

  for (const [i, player] of misses.entries()) {
    fame[player.normalizedName] = await searchViews(player.name);
    if (i % 25 === 0) {
      await save();
      console.log(`search ${i}/${misses.length}`);
    }
    await sleep(300);
  }
  await save();
  console.log(`saved ${Object.keys(fame).length}`);
}
main();

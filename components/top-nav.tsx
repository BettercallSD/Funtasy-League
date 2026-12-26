"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Session } from "next-auth";
import { LEAGUES, LEAGUE_ACCENT_CLASSES, type LeagueSlug } from "@/lib/leagues";
import { AccountMenu } from "@/components/account-menu";
import { BrandMark, SparklesIcon, UsersIcon } from "@/components/icons";

// These two competitions' emblems are dark/monochrome and disappear against
// the dark nav background — give just those a subtle light tile behind them.
const NEEDS_LIGHT_BADGE = new Set<LeagueSlug>(["premier-league", "ligue-1"]);

export function TopNav({ session }: { session: Session | null }) {
  const pathname = usePathname();

  return (
    <header className="border-bk-border bg-bk-bg/85 sticky top-0 z-40 border-b backdrop-blur-md">
      <div className="mx-auto flex h-15 max-w-6xl items-center gap-3 px-4 sm:gap-5">
        <Link href="/" className="group flex shrink-0 items-center gap-2.5">
          <BrandMark className="h-8 w-8 shrink-0 transition-transform group-hover:scale-105" />
          <div className="hidden leading-none sm:block">
            <span className="font-display text-bk-text block text-lg font-bold tracking-tight uppercase">
              Funtasy League
            </span>
            <span className="text-bk-text-muted block text-[10px] font-medium tracking-wider uppercase">
              Top 5 Europe
            </span>
          </div>
        </Link>

        <div className="bg-bk-border hidden h-6 w-px shrink-0 sm:block" />

        <nav
          aria-label="Main navigation"
          className="no-scrollbar flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-x-auto sm:gap-1"
        >
          {LEAGUES.map((league) => {
            const href = `/leagues/${league.slug}`;
            const isActive =
              pathname.startsWith(`/leagues/${league.slug}`) ||
              pathname.startsWith(`/predict/${league.slug}`) ||
              pathname.startsWith(`/guest/predict/${league.slug}`);
            const accent = LEAGUE_ACCENT_CLASSES[league.slug];
            return (
              <Link
                key={league.slug}
                href={href}
                title={league.name}
                aria-label={league.name}
                aria-current={isActive ? "page" : undefined}
                className={`group relative flex h-full shrink-0 items-center gap-2 border-b-2 px-2.5 transition-all sm:px-3 ${
                  isActive
                    ? `${accent.border} text-bk-text`
                    : "text-bk-text-secondary hover:text-bk-text border-transparent opacity-70 hover:opacity-100"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-transform group-hover:scale-105 ${
                    NEEDS_LIGHT_BADGE.has(league.slug) ? "bg-slate-100 p-0.5" : ""
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- external competition emblem, not in next/image's remote allowlist */}
                  <img
                    src={league.logoUrl}
                    alt={league.name}
                    className="h-full w-full object-contain"
                  />
                </span>
                <span className="font-display hidden text-xs font-semibold tracking-wide whitespace-nowrap uppercase lg:inline">
                  {league.shortName}
                </span>
              </Link>
            );
          })}

          <div className="bg-bk-border mx-1.5 h-5 w-px shrink-0" />

          <Link
            href="/friend-leagues"
            className={`font-display flex h-full shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-sm font-semibold tracking-wide whitespace-nowrap transition-colors sm:px-3 ${
              pathname.startsWith("/friend-leagues")
                ? "border-bk-text text-bk-text"
                : "text-bk-text-secondary hover:text-bk-text border-transparent"
            }`}
          >
            <UsersIcon className="h-3.5 w-3.5 opacity-80" />
            <span className="sm:hidden">Friends</span>
            <span className="hidden sm:inline">Friend Leagues</span>
          </Link>

          <Link
            href="/rare"
            className={`font-display flex h-full shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-sm font-semibold tracking-wide whitespace-nowrap transition-colors sm:px-3 ${
              pathname.startsWith("/rare")
                ? "border-bk-champion text-bk-champion"
                : "text-bk-text-secondary hover:text-bk-text border-transparent"
            }`}
          >
            <SparklesIcon className="h-3.5 w-3.5 opacity-80" />
            <span>Worldie</span>
          </Link>
        </nav>

        <AccountMenu session={session} />
      </div>
    </header>
  );
}

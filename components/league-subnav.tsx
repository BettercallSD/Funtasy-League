"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LEAGUE_ACCENT_CLASSES, type LeagueSlug } from "@/lib/leagues";
import {
  FlameIcon,
  LayoutGridIcon,
  ListOrderedIcon,
  StarIcon,
  TrophyIcon,
} from "@/components/icons";

export function LeagueSubNav({ slug }: { slug: LeagueSlug }) {
  const pathname = usePathname();
  const accent = LEAGUE_ACCENT_CLASSES[slug];

  const tabs = [
    {
      href: `/leagues/${slug}`,
      label: "Overview",
      icon: LayoutGridIcon,
      active: pathname === `/leagues/${slug}`,
    },
    {
      href: `/predict/${slug}`,
      label: "Predict",
      icon: ListOrderedIcon,
      active: pathname === `/predict/${slug}` || pathname === `/guest/predict/${slug}`,
    },
    {
      href: `/leagues/${slug}/live`,
      label: "Live Table",
      icon: FlameIcon,
      active: pathname === `/leagues/${slug}/live`,
    },
    {
      href: `/leagues/${slug}/leaderboard`,
      label: "Leaderboard",
      icon: TrophyIcon,
      active: pathname === `/leagues/${slug}/leaderboard` || pathname === `/leagues/${slug}/recap`,
    },
    {
      href: `/leagues/${slug}/matches`,
      label: "Ratings",
      icon: StarIcon,
      active: pathname === `/leagues/${slug}/matches`,
    },
  ];

  return (
    <nav
      aria-label="League sections"
      className="border-bk-border -mx-4 mt-5 flex gap-1 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`font-display flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold tracking-wide whitespace-nowrap transition-colors ${
              tab.active
                ? `${accent.border} text-bk-text`
                : "text-bk-text-secondary hover:text-bk-text border-transparent"
            }`}
          >
            <Icon className={`h-3.5 w-3.5 ${tab.active ? accent.text : "opacity-70"}`} />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

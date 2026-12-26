import type { Session } from "next-auth";
import Image from "next/image";
import Link from "next/link";
import { signInWithGoogle, signOutAction } from "@/lib/actions/auth-actions";
import { ChevronDownIcon, LogOutIcon, UserIcon, UsersIcon } from "@/components/icons";

export function AccountMenu({ session }: { session: Session | null }) {
  if (!session?.user) {
    return (
      <form action={signInWithGoogle} className="shrink-0">
        <button
          type="submit"
          className="font-display bg-bk-text text-bk-bg cursor-pointer rounded-lg px-4 py-1.5 text-sm font-bold tracking-wide uppercase transition-all hover:bg-white"
        >
          Sign in
        </button>
      </form>
    );
  }

  const { name, image } = session.user;

  return (
    <details className="group relative shrink-0">
      <summary className="border-bk-border bg-bk-surface hover:bg-bk-surface-raised hover:border-bk-border-strong flex cursor-pointer list-none items-center gap-2 rounded-lg border py-1 pr-2 pl-1 transition-colors">
        {image ? (
          <Image src={image} alt="" width={26} height={26} className="rounded-md" />
        ) : (
          <span className="bg-bk-surface-elevated text-bk-text flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-md text-xs font-bold">
            {name?.[0]?.toUpperCase() ?? "?"}
          </span>
        )}
        <span className="text-bk-text hidden max-w-24 truncate text-xs font-semibold sm:inline">
          {name}
        </span>
        <ChevronDownIcon className="text-bk-text-muted hidden h-3.5 w-3.5 transition-transform group-open:rotate-180 sm:block" />
      </summary>
      <div className="border-bk-border-strong bg-bk-surface-raised absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-xl border p-1.5 shadow-2xl shadow-black/50">
        <div className="border-bk-border mb-1 border-b px-2.5 py-2">
          <p className="text-bk-text truncate text-xs font-semibold">{name ?? "Account"}</p>
          <p className="text-bk-text-muted truncate text-[11px]">{session.user.email}</p>
        </div>
        <Link
          href="/me"
          className="text-bk-text-secondary hover:bg-bk-surface-elevated hover:text-bk-text flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors"
        >
          <UserIcon className="h-4 w-4 opacity-80" />
          My predictions
        </Link>
        <Link
          href="/friend-leagues"
          className="text-bk-text-secondary hover:bg-bk-surface-elevated hover:text-bk-text flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors"
        >
          <UsersIcon className="h-4 w-4 opacity-80" />
          Friend leagues
        </Link>
        <div className="border-bk-border my-1 border-t" />
        <form action={signOutAction}>
          <button
            type="submit"
            className="text-bk-text-secondary hover:bg-bk-bundesliga/12 hover:text-bk-bundesliga flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors"
          >
            <LogOutIcon className="h-4 w-4 opacity-80" />
            Sign out
          </button>
        </form>
      </div>
    </details>
  );
}

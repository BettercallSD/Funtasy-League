import Link from "next/link";
import { signIn } from "@/lib/auth";
import { ArrowRightIcon, BrandMark, GoogleIcon } from "@/components/icons";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;

  async function signInAction() {
    "use server";
    await signIn("google", callbackUrl ? { redirectTo: callbackUrl } : undefined);
  }

  const predictMatch = callbackUrl?.match(/^\/predict\/([a-z0-9-]+)/);
  const guestHref = predictMatch ? `/guest/predict/${predictMatch[1]}` : null;

  const subtitle = predictMatch
    ? "Sign in with Google to lock in your official prediction and join the leaderboards."
    : "Sign in with Google to unlock predictions, friend leagues, live tables, and Worldie.";

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="bk-panel bk-pitch-grid relative w-full overflow-hidden p-8 text-center shadow-2xl shadow-black/50">
        <BrandMark className="mx-auto h-12 w-12" />
        <h1 className="font-display text-bk-text mt-4 text-3xl font-bold tracking-tight uppercase">
          Funtasy League
        </h1>
        <p className="text-bk-text-secondary mt-2 text-sm leading-relaxed">{subtitle}</p>

        <form action={signInAction} className="mt-6">
          <button
            type="submit"
            className="bg-bk-text text-bk-bg flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl px-5 py-3 text-sm font-semibold transition-colors hover:bg-white"
          >
            <GoogleIcon className="h-4.5 w-4.5" />
            Continue with Google
          </button>
        </form>

        <p className="text-bk-text-muted mt-4 text-[11px]">
          Google OAuth only — no passwords stored, ever.
        </p>

        {guestHref && (
          <Link
            href={guestHref}
            className="text-bk-text-secondary hover:text-bk-text border-bk-border mt-5 inline-flex w-full items-center justify-center gap-1.5 border-t pt-4 text-xs font-medium transition-colors"
          >
            Or try it as a guest without signing in
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    </main>
  );
}

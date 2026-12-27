# Project: Funtasy League

A football prediction game covering Europe's top 5 leagues (Premier League, La Liga, Serie A,
Bundesliga, Ligue 1). Users predict the full final league table (via drag-and-drop) plus six award
categories, compete with friends in private leagues, and appear on public per-league leaderboards.
"Funtasy League" is the brand voice — playful, football-fan energy, never corporate. Tagline
territory: "Let's test your football knowledge." Bragging rights at season end are just medals for
the top 3 finishers (🥇🥈🥉) within each scope (a public league-season leaderboard, or a friend
league) — no named tiers beyond that. A #1 finish still gets the full "🏆 [NAME] IS THE FUNTASY
LEAGUE CHAMPION" treatment on their personal recap page. Lean into this voice in microcopy,
empty states, and loading messages — it's the main thing that keeps this from feeling like generic
template software.

## Tech stack (all free-tier)

- Next.js (App Router) + TypeScript
- Prisma ORM + PostgreSQL (Neon free tier)
- Auth.js (NextAuth v5), Google OAuth as the only sign-in method — no passwords stored, ever
- Tailwind CSS
- Zod for all input validation
- Deployed on Vercel (free tier), Vercel Cron for scheduled jobs
- football-data.org free tier API for live standings/scorers
- Cloudflare Turnstile for bot protection on the no-login guest flow

## Non-negotiable security rules

- Never write raw SQL. All database access goes through Prisma's query builder — this is what
  makes the app SQL-injection-proof, not an afterthought bolted on later.
- Every API route or server action that mutates data validates its input with a Zod schema BEFORE
  touching the database, and checks the server-side session before doing anything user-specific.
- Admin-only routes check a server-side `isAdmin` flag on the User record — never trust a client-
  sent role claim.
- Session cookies: httpOnly, secure, sameSite. No tokens or secrets ever shipped to the client.
- Rate-limit: auth endpoints, the guest prediction endpoint, the claim endpoint, and the
  friend-league join endpoint. These are the four places an anonymous or low-friction actor can
  hit the app repeatedly.
- Guest (no-login) submissions require a Cloudflare Turnstile pass before they touch the database.
- Set standard security headers (CSP, X-Frame-Options, X-Content-Type-Options) in `next.config` or
  middleware.
- All environment secrets live in `.env` (gitignored) with a committed `.env.example` showing the
  required keys with placeholder values.
- No user-supplied text is ever rendered as raw HTML.

## Design language — avoid generic AI-SaaS look

- Dark, dense, data-driven — think FotMob/SofaScore, not a marketing landing page. No big gradient
  hero banners, no rounded-blob illustrations, no generic stock photography.
- Dark charcoal/navy base. Each league gets its own accent color pulled from that league's real
  competition branding, adapted to sit well on a dark background (not raw saturated web colors).
- Club crests do the visual work that icons or illustrations would otherwise do.
- Typography: a tight/condensed grotesk for tables and numbers — data density matters more than
  whitespace here. Avoid soft rounded "friendly SaaS" fonts.
- Real data tables, not oversized cards, for anything list-like (standings, leaderboards).

## Core data model (season-versioned — never lose this)

- `League` — id, name, slug, accentColor
- `Season` — id, leagueId, year, teamCount, directRelegationCount, playoffRelegationCount,
  championsLeagueSlots, europaLeagueSlots, conferenceLeagueSlots, predictionLockAt, status.
  **All of these counts are admin-configured per season, not hardcoded** — league formats and
  European slot counts genuinely change year to year (e.g. Bundesliga/Ligue 1 relegate fewer teams
  than the other three, and European slot counts shift with UEFA coefficient rules). European
  qualification is entered per competition (Champions League / Europa League / Conference League)
  rather than one combined count, since each shifts independently — the sum of the three is the
  "top-bracket" N used in scoring below.
- `Team`, `SeasonTeam` (which teams are in which league that season, promoted/relegated flags)
- `Player` — for the award-category search/autocomplete, includes dateOfBirth (needed for the
  under-23 Young Player of the Season category) and current team
- `User` — googleId, email, name (from Google), image, isAdmin, username (optional, unique,
  user-chosen — takes precedence over `name` everywhere a user's identity is shown, since some
  people don't want to predict under their real name)
- `Prediction` — userId (nullable for guests), seasonId, guestToken (nullable), isGuest, lockedAt,
  claimed
- `PredictionTableEntry` — predictionId, teamId, predictedPosition (the dragged order)
- `PredictionAward` — predictionId, category enum, value (playerId or teamId depending on category)
- `SeasonResult` — the finalized ground truth once a season ends: final table positions + award
  winners, used to score every prediction against
- `FriendLeague` — creatorId, name, inviteCode, scoped to one or more Season ids chosen at creation.
  No member cap — any number of people can join.
- `FriendLeagueMember`

## Scoring rules (exactly this — keep it simple, this is final)

| Prediction                                                                                           | Points                   |
| ---------------------------------------------------------------------------------------------------- | ------------------------ |
| Champion correct                                                                                     | 25                       |
| Top-bracket team (any order, N = `championsLeagueSlots + europaLeagueSlots + conferenceLeagueSlots`) | 10 each                  |
| Exact league position (any team, stacks with the above — e.g. exact champion = 25+5=30)              | +5 bonus                 |
| Relegated team (any order, counts direct + playoff relegation slots)                                 | 10 each                  |
| Golden Boot (top scorer)                                                                             | 20                       |
| Most assists                                                                                         | 20                       |
| Young Player of the Season (U23)                                                                     | 15                       |
| Player of the Season                                                                                 | 25                       |
| Surprise Team                                                                                        | 0 (hot take, not scored) |
| Disappointing Team                                                                                   | 0 (hot take, not scored) |

Tie-breaker for any leaderboard: whoever has the most "+5 exact position" bonuses wins the tie.
If still tied, they're shown tied — no further tiebreak.

Surprise Team and Disappointing Team stay as prediction categories — they're just no longer worth
points. They're the "hot take" picks, made before a ball is kicked, so the interesting part is
whether a user called it, not extra leaderboard points. Correctness is still tracked and shown on
recap pages ("you called it" / "you missed on this one"), it just doesn't add to the total score.

## How award categories get resolved at season end

- **Golden Boot, Most Assists, Young Player of the Season, Player of the Season** — commissioner
  (admin) manually enters the winner. (Optional future enhancement: for Premier League specifically,
  the real PFA awards — Young Player of the Season, Player of the Season — could be pulled in as
  ground truth instead of an admin call — not required for v1.)
- **Surprise Team / Disappointing Team** — calculated automatically: take the average predicted
  finishing position for each team across all _locked, non-guest_ predictions for that season, and
  compare it to the actual final position. The team that most outperformed the community's average
  expectation is Surprise Team; the team that most underperformed it is Disappointing Team. Show
  the math on the result page ("Community expected 8th, finished 3rd"). Give the admin a manual
  override for edge cases.
- **Young Player of the Season** is restricted to players under 23 at the time — the search/
  autocomplete only surfaces eligible players, and submission is rejected server-side if the picked
  player turns out not to qualify. **Player of the Season** is the same commissioner-manual-pick
  mechanic with no age restriction (any player, any age) — it mirrors the real, official end-of-
  season league award, so the commissioner enters whoever that turns out to be. (This category used
  to be an age-restricted "Emerging Player", then an ungrounded "Surprise Player" with no real-world
  award to check it against — landed here since an official Player of the Season award actually
  exists to reference.)

## Prediction locking

One global lock date per season, admin-set (not hardcoded), intended to be set to that season's
earliest-starting league's kickoff at minimum, and no later than that league finishing its first
full matchweek. Before that date, a user can edit their table order and award picks — and click
"Lock in" — as many times as they want; locking in isn't a one-time, irreversible action, it just
marks the prediction as a real (non-draft) entry that counts if the season gets finalized. After
the lock date, no predictions (new or edited) are accepted for that season. If someone signs up
after the lock has passed, they've missed the competitive window for that season entirely — they
can still use guest mode, just not the ranked one.

## Guest mode (no account required)

- Full drag-the-table + award-picks flow, usable by anyone, any time, no login.
- On submission: Turnstile check, rate-limited by IP, generates a shareable result card image
  (predictions + a timestamp/label like "Predicted after GW1") plus a unique link tied to an
  anonymous `guestToken` record in the database.
- Guest predictions **never** enter the public leaderboard, a friend league, or the Surprise/
  Disappointing Team community-average calculation, under any circumstance — this boundary is
  structural (a `isGuest` flag checked everywhere scoring is aggregated), not a UI-level hide.
- A signed-up user can "claim" a guest prediction via its link/token, attaching it to their profile
  as personal history only. **Cap: one claimable guest prediction per account, ever** — the first
  successful claim locks the slot; later claim attempts are rejected. This stops someone from
  making a pile of guesses and cherry-picking the best one after results are known.
- Claiming a guest prediction never transfers points into the real competitive game. To actually
  compete, a signed-up user makes a separate, fresh prediction through the normal locked flow.

## Leaderboards

- **Private friend leagues**: creator picks which season(s) the league covers at creation time.
  Points are summed only across that agreed scope, so members are always compared like-for-like.
  Invite via a shareable link with a short code, permanent for the life of the league (no
  regenerate option — the code stays the same); creator can remove members. No member cap.
- **Public leaderboards**: one per league per season (never combined across leagues, and never
  scoped to a friend group like FriendLeague is), ranking every locked, non-guest prediction for
  that league-season. "Public" describes the scope (every signed-up predictor, not a private
  friend group) — viewing still requires being signed in, same as the live projected leaderboard;
  neither is visible to a logged-out or guest visitor, who gets sent to sign in instead.

## Match ratings (separate mode from the prediction game)

After a match finishes, signed-in users rate the players who started, the substitutes who came on,
and each team's manager, 1–10. Ratings never feed prediction scoring.

- **Data:** `Match` rows (fixtures/results) and `Coach` rows (current manager per team) are synced
  from football-data.org by Vercel Cron (`/api/cron/sync-matches`, plus coaches in the squad sync).
  The free tier has **no lineup/bench/substitution data**, so the Started / Sub-on tag is chosen
  by the rater, and a player's displayed role is the majority tag. When a paid lineup provider is
  added, only the match sync changes — the `MatchRating` tables stay the same.
- **Rules (`lib/match-ratings.ts`):** rating opens when a match is `FINISHED` and closes
  `RATING_WINDOW_HOURS` (7 days) after kickoff. A user's submission replaces their earlier ratings
  for that match (edit or clear freely until the window closes). At most 11 starters and 9 subs per
  team. A player's/manager's fan average is hidden until `MIN_VOTES_TO_SHOW` (3) votes.
- **Pages:** `/leagues/[slug]/matches` (finished matches), `/matches/[id]` (rate + fan ratings).
- **Security:** the submit action checks the session, validates with Zod, rate-limits per user,
  and verifies every rated player/manager belongs to one of the two teams in that match.

## Worldie (daily rarity trivia, separate mode; routes and code use "rare")

Seven prompts per UTC day (3 from our squad data: club squads and positions, goalkeepers, age
groups; 4 history questions from the hand-written `lib/rare/trivia.ts`: 2 famous scorelines,
1 award, 1 trophy winners), 30 seconds each. Signed-in users pick one answer each from
search; the fewer other players pick the same answer, the more it scores. Picks lock in and can't be
changed. Never feeds prediction scoring.

- **Prompts:** generated lazily the first time anyone opens `/rare` for a day
  (`lib/rare/generator.ts`), from templates over our own Player/Team data, seeded by the date. A prompt
  is only used if enough valid answers exist. Each prompt stores a machine-readable filter
  (`lib/rare/filters.ts`) used both to offer search results and to reject invalid picks server-side.
- **Scoring (`lib/rare/scoring.ts`):** a prompt is scored only once the day is over (midnight UTC) and
  only if it got `MIN_PICKS_TO_SCORE` (10) answers — rarity needs a crowd. Tiers by share of players who
  gave the same answer: unique 100, ≤5% 85, ≤15% 60, ≤35% 30, else 10. Scoring runs on demand when a
  finished day's results page is opened (`ensureScored`, idempotent).
- **Preset scores (`lib/rare/fixed-points.ts`, `trivia.ts`):** final the moment you shoot. History
  answers are hand-set (20-100) by how obvious they are. Squad answers are ranked against the other
  valid answers by Wikipedia pageviews (`lib/rare/fame.json`, rebuilt with
  `npx tsx scripts/build-fame.ts` after a squad sync): the better known, the fewer points.
- **Pages:** `/rare` (play today), `/rare/results?date=` (my answers, most common answers, day leaderboard).

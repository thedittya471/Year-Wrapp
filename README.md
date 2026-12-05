# GitHub Wrap

Enter a GitHub username, get a short story of that person's public year. Two apps in one pnpm workspace:
`apps/api` (Express) and `apps/web` (Next.js). Plans live in `tasks/`.

## Setup

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm test        # no GitHub credential needed
```

## Run the API

```sh
cp .env.example .env                       # git-ignored; fill in GITHUB_TOKEN
ln -s ../../.env apps/api/.env; ln -s ../../.env apps/web/.env.local   # both apps read the root file
pnpm --filter @wrap/api start            # or `dev` for watch mode
```

Settings (all in `apps/api/.env.example`): `PORT`, `FRONTEND_ORIGIN` (CORS allowlist), `GITHUB_TOKEN` (server-side only),
`RELEASED_YEARS`, `TRUST_PROXY`, and optional `ARCHETYPE_THRESHOLDS` and `MONGODB_URI`. A missing or invalid setting stops startup and the message names the setting, never its value.

The token only needs to read public data (a fine-grained token with no extra permissions, or a classic token with no scopes).

In a second terminal, run `NEXT_PUBLIC_API_BASE_URL=http://localhost:3001 pnpm dev:web` and open
[localhost:3000](http://localhost:3000) to look up a real GitHub username.

## Wrap storage (MongoDB)

A lookup checks MongoDB first. If a current wrap is stored for that username, edition, view, and time zone, it is
shown with no GitHub calls. Otherwise the API builds it from GitHub, shows it, and stores it, replacing the old record.
Party hosts and members go through the same lookup. Nothing is ever deleted: the stored wraps are also the data for
next year's comparisons.

A stored wrap stops being current when:

- **a new day has completed** since its data ends. Every edition covers January 1 through November 30; before
  December 1 a wrap covers activity through yesterday, because today is still in progress. From December 1 an edition
  is final, so it is never rebuilt for a new day.
- **the collection or archetype rules changed** (`SCOPE_VERSION` or `RULES_VERSION` in `apps/api/src/wrap/snapshot.js`).
- **it is incomplete** and was built more than an hour ago (`STORE_LIMITS.incompleteRetryMs`).

If GitHub cannot be reached while rebuilding (outage, rate limit, throttle), the stored wrap is shown instead.

```sh
pnpm db:up            # starts the mongo service from docker-compose.yml (data survives restarts in the mongodata volume)
pnpm test:stores      # integration tests against it (uses a separate wrap_test database)
pnpm db:down          # stops it; data is kept
```

Then set `MONGODB_URI=mongodb://wrap:change-me@localhost:27017/wrap?authSource=admin` in `.env` (the database name is
the URI path; the user and password are `MONGO_USER` and `MONGO_PASSWORD`). If another project already uses port 27017,
set `MONGO_HOST_PORT` in `.env` and use that port in the URI. The same compose file runs the production stack, where the
api service reaches MongoDB on the internal network.

- Each record in the `wraps` collection holds the wrap plus `userId`, `login`, `year`, `view`, `timeZone`, `asOf`,
  `complete`, the scope and rule versions, `createdAt`, and `updatedAt`.
- Without `MONGODB_URI`, wraps are kept in process (the 500 most recently used) and lost on restart. Tests use this.
- If MongoDB goes down, lookups keep working from GitHub. The API logs `store_unavailable` once and
  `store_recovered` when it is back.

In the Docker Compose deployment (`.github/workflows/deploy.yml`) the api service gets its `MONGODB_URI` from the compose file. Set a strong `MONGO_PASSWORD` in the server's `.env`.

## Recap data

The username form requests `/api/wrap?username=<handle>&view=recap`. Its nine slides use
GitHub's public profile calendar for total contributions, longest streak, busiest month, and
busiest weekday. If the public calendar is unavailable, the recap labels its GitHub GraphQL
calendar fallback.
The current year covers completed UTC days. Language percentages use GitHub’s code-byte
breakdown for owned public repositories, excluding forks. Stars are current totals across
all public repositories the user owns. Repository and
language pages are followed before returning the recap. Both metrics use GitHub's
repository-level data and the calendar uses GitHub's profile attribution rules.

The profile slide shows the developer archetypes earned from observed public activity. The main archetype also appears on the share card. See [ARCHETYPES.md](ARCHETYPES.md) for criteria, data coverage, and threshold overrides.

On the final slide, **You vs 2025** compares contributions, longest streak, active days,
busiest month, and busiest weekday against the previous full calendar year. The dialog
labels the cutoff for an in-progress edition and uses public profile calendar data for both years.

## Smoke check

```sh
curl localhost:3001/health                                        # {"status":"ok"}, no GitHub call
curl 'localhost:3001/api/wrap?username=<handle>&view=recap'       # latest released year
curl 'localhost:3001/api/wrap?username=<handle>&view=recap&year=2026' # explicit released year
curl 'localhost:3001/api/wrap?username=<handle>&year=2030'        # 400 YEAR_UNAVAILABLE, no GitHub call
```

Repeat one request: the second answer should come from the cache (the server log line shows `"cache":"hit"`).
Compare the summary against the profile’s public GitHub contribution calendar.

## Try the demo stories

Run `pnpm demo:api` and `pnpm demo:web` in separate terminals, then open [localhost:3100](http://localhost:3100).
Try `meera-builds` for the full nine-slide recap, `quiet-dev` for a zero-activity calendar, or
`ghost-dev` for a missing account. The demo uses fixtures and needs no GitHub token.

## Enable a new edition (for example 2027)

1. Set `RELEASED_YEARS=2026,2027` in the API environment. The latest year in the list becomes the default for new lookups.
2. Restart or redeploy the API. Years in the future are rejected at startup.
3. Verify without rebuilding the frontend: `?username=<handle>` returns `"year": 2027`, `&year=2026` still works,
   and `releasedYears` in both responses lists `[2026, 2027]`.

To withdraw an edition, remove it from `RELEASED_YEARS` and restart. Cached entries for it stop being served.

## Limits

Request, page, repo, cache and throttle limits are constants in `apps/api/src/config.js`. They are provisional
until measured against real profiles (see "Pilot measurements" in `tasks/plan.md`).

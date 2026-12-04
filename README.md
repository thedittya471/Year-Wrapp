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
`RELEASED_YEARS`, `TRUST_PROXY`. A missing or invalid setting stops startup and the message names the setting, never its value.

The token only needs to read public data (a fine-grained token with no extra permissions, or a classic token with no scopes).

In a second terminal, run `NEXT_PUBLIC_API_BASE_URL=http://localhost:3001 pnpm dev:web` and open
[localhost:3000](http://localhost:3000) to look up a real GitHub username.

## Profile statistics

Set `MONGODB_URI` in the API environment to enable homepage statistics. Use the URI
of an Atlas cluster reachable by your Vercel API and a database user with read/write
access to `year_wrapp`. The root `.env` is used for local development. For production,
set the same variable on the Vercel API project. Keep the URI off the frontend.

The [Mongoose schema](apps/api/src/models/wrapped-profile.schema.js) defines the fields and
index for `year_wrapp.wrapped_profiles`, which stores one document per GitHub account ID across all
editions, with the username and a UTC timestamp from the first recorded successful
lookup. Repeat lookups and renamed handles count once. The API creates the date index
on the first stats request. `GET /api/stats` reads fresh counts for today (UTC),
the last 7 and 30 days, and all time. A new profile write completes before a
successful wrap response when MongoDB is available.
These count profiles looked up, so they may differ from the
number of people using the site. Historical lookups before this feature are unavailable.
Recap lookups still work when the database is unset or unreachable.

### Visitor locations

The API can store the approximate country and city of the request that first
wrapped each profile, plus rounded coordinates for globe markers when available.
It does not store raw IP addresses, geolocate previous records, or publish location
data attached to individual profiles. Each period shows up to five countries
and eight cities. A city needs at least three distinct profiles in that period
to appear in the list or on the globe.

Leave `GEO_PROVIDER` blank on Vercel when system environment variables are exposed,
or explicitly set `GEO_PROVIDER=vercel` on the API project.
On a Docker VM, proxy the API through Cloudflare and enable its
[Add visitor location headers managed transform](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/#add-visitor-location-headers).
Make sure the API origin only accepts requests through your trusted proxy
(for example, via a Cloudflare Tunnel with a private API port) before setting
`GEO_PROVIDER=cloudflare`. This keeps callers from supplying their own location
headers directly. Set `GEO_PROVIDER=none` to turn off location collection.
The static web export and Express API can both run outside Vercel.
Direct localhost requests have no visitor location headers. To test location
collection locally, use a separate test MongoDB and send sample headers to
the local API with the matching provider enabled.

When moving the database to the Docker VM, give MongoDB a persistent volume, enable
authentication, and keep its port on the private container network. Pause profile
tracking while exporting `year_wrapp.wrapped_profiles` from Atlas and restoring it
on the VM. Then set the API's `MONGODB_URI` to the VM connection string and verify
the totals before enabling tracking again.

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

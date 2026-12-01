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

## Smoke check

```sh
curl localhost:3001/health                                        # {"status":"ok"}, no GitHub call
curl 'localhost:3001/api/wrap?username=<handle>'                  # latest released year
curl 'localhost:3001/api/wrap?username=<handle>&year=2026'        # explicit released year
curl 'localhost:3001/api/wrap?username=<handle>&year=2030'        # 400 YEAR_UNAVAILABLE, no GitHub call
```

Repeat one request: the second answer should come from the cache (the server log line shows `"cache":"hit"`).
Open a few receipt links in the response and compare dates, authors and licenses with GitHub.

## Try the demo stories

Run `pnpm demo:api` and `pnpm demo:web` in separate terminals, then open [localhost:3100](http://localhost:3100).
The demo accepts the sample usernames below and needs no GitHub token. Each seasonal handle picks its own demo date by default.

| Username | What to look for |
| --- | --- |
| `meera-builds` | A personal project and a merged PR, followed by the activity graph, repo and language rankings, and share card. |
| `sept-builder` / `sept-upstream` | September invitation for a new or returning contributor, with program links on the final beat. |
| `october-first-pr` | October in progress and a first observed open PR. |
| `great-october` / `roast-october` / `dry-october` | Strong October with a November return, October run then quiet, or a covered quiet October. |
| `october-builder` / `one-upstream` | A busy personal-build October with an upstream nudge, or one upstream PR that merged. |
| `december-closer` | November wrap with an open PR and a December callback. |
| `january-empty` / `december-empty` | Early-year dusty desk or year-end spider promotion, with a GSoC link. |
| `quiet-dev` / `one-commit` / `last-save` | New account, a single commit plus a language card, or an older public repo worth revisiting. |
| `week-by-week` / `one-frame` / `comeback` | Recurring weeks, one missing commit day and return, or a longer gap before coming back. |
| `starter-readme` / `side-quests` / `release-ready` | Starter README roast, several projects, or a published release. |
| `first-pr` / `one-upstream` / `closed-pr` | Opened, merged, or closed PR. |
| `issue-scout` / `review-buddy` / `lights-on` | Bug report, PR review, or repeated reviews in their own project. |
| `partial-dev` / `ghost-dev` | Limited coverage or a missing account. |

For **`spider-return`**, start the API with `DEMO_WRAP_DATE=2026-01-24T12:00:00Z pnpm demo:api` and view the handle.
Restart with plain `pnpm demo:api` and look up the same handle in the same browser. The November fixture adds a public project and recalls the dusty desk.

## Enable a new edition (for example 2027)

1. Set `RELEASED_YEARS=2026,2027` in the API environment. The latest year in the list becomes the default for new lookups.
2. Restart or redeploy the API. Years in the future are rejected at startup.
3. Verify without rebuilding the frontend: `?username=<handle>` returns `"year": 2027`, `&year=2026` still works,
   and `releasedYears` in both responses lists `[2026, 2027]`.

To withdraw an edition, remove it from `RELEASED_YEARS` and restart. Cached entries for it stop being served.

## Limits

Request, page, repo, cache and throttle limits are constants in `apps/api/src/config.js`. They are provisional
until measured against real profiles (see "Pilot measurements" in `tasks/plan.md`).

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

## Enable connected GitHub recaps

1. Register a new [GitHub OAuth App](https://github.com/settings/applications/new). For local development, set
   **Homepage URL** to `http://localhost:3000` and **Authorization callback URL** to
   `http://localhost:3001/api/github/callback`. Use the deployed HTTPS URLs in production.
2. Copy the OAuth App's **Client ID** and generate a **Client secret**. Put them in the API environment as
   `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET`. Set `GITHUB_OAUTH_CALLBACK_URL` to the exact callback URL.
   Keep the existing `WRAP_SESSION_KEY`, or generate one with `openssl rand -hex 32` for a new environment.
   Share that key across API instances. Keep `GITHUB_TOKEN` for the public username lookup.
3. Use the same site for the frontend and API (for example, `wrap.example.com` and `api.example.com` over HTTPS).
   Local development works with two `localhost` ports. For deployments on unrelated hosting domains, use same-site
   custom domains or route the API through the frontend origin so authenticated requests can carry the session cookie.
   The callback returns to the first origin configured in `FRONTEND_ORIGIN`.
4. Restart the API and choose **Connect GitHub for private activity**. After GitHub authorizes the account, the recap
   automatically discovers repos the user owns, collaborates on, or can read through an organization membership.
   The recap also lists organizations GitHub makes visible to the OAuth token.

Existing GitHub App credentials (`GITHUB_APP_*`) can be removed from the environment after switching. Users reconnect once
with the OAuth App. GitHub OAuth requires the broad `repo` scope, which can grant repository write access. Wrapped only
reads repository data and uses `read:org` to list memberships. A successful connection opens the same story player as
a username lookup, with the account’s authorized activity included. Organization policies and SSO can restrict the data GitHub
returns. The recap covers default-branch commits and observed activity in the selected year, with limits on GitHub requests
and pagination. A connected recap follows available pages before generating the story. If GitHub interrupts that scan,
Wrapped reports the failure and the user can retry. Username lookups keep their smaller request budget. Typing your own
username while signed in opens the connected recap. The PNG shows public data by default with an option to include
combined activity counts. Private repository names, messages, and links stay in the signed-in story.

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

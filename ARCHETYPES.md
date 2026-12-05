# GitHub Wrapped developer archetypes

The recap awards archetypes for observed GitHub activity in the selected edition. The profile slide shows up to five archetypes, and the share card uses the primary archetype. The recap and story APIs return the same format. Archetypes are for entertainment.

## Activity patterns

| Archetype | Tagline | Default qualification |
| --- | --- | --- |
| Midnight Menace | Production fears you after 2 AM. | At least 50 authored commits, with at least 40% from midnight up to 5 a.m. local time, or at least 12 local commit days with a commit from 10 p.m. up to 5 a.m. on at least 60% of those days. The first route also shows the busiest local commit hour. The second is the former Night Owl rule. |
| Repo Gravekeeper | A few projects went quiet. | Created at least 10 personal, public, unarchived non-forks in the edition. At least 60% of eligible repos have 90 or more days without observed activity and a complete release check that found no public release before the cutoff. Repos younger than 90 days are excluded from the inactivity denominator. |
| Merge Merchant | Your code? Our code. | The user is the verified merge actor on at least 30 PRs, including at least 10 by other people. Verified merges must be at least 1.5 times the number of public PRs the user authored during the edition. |
| Stack Hopper | New framework. New personality. | Changed lines span at least 3 repositories and 5 languages, counting each repository's lines as its primary language. Each qualifying language accounts for at least 5% of those lines, and the largest share is at most 50%. |
| One-Trick Pony | If it can't be built in your language, it shouldn't exist. | At least 50 authored commits, with at least 85% of changed lines in repositories whose primary language is the same. |
| Weekend Warrior | Monday to Friday is just the loading screen. | At least 50 authored commits, with at least 60% on Saturdays or Sundays across at least 8 distinct local weekends. Saturday and the following Sunday count as one weekend. |
| Refactor Addict | It worked perfectly. So naturally, you rewrote it. | At least 50 authored commits, of which at least 15 and at least 25% match refactoring terms. Authored PR titles matching the same keywords can appear in the proof. |
| Bug Necromancer | Fixed one bug. Resurrected three. | At least 50 authored commits, of which at least 20 and at least 35% match fix, hotfix, regression, or revert terms. This records maintenance activity. |
| The Architect | Your to-do app has seven microservices. | At least 50 authored commits, of which at least 15 and at least 25% have messages that mention infrastructure or architecture work. At least 3 distinct categories must be present. |
| The Silent Assassin | No noise. Just massive pull requests. | Between 15 and 150 measurable non-merge commits across at least 3 active months. Their median size is at least 150 changed lines, and they total at least 5,000 additions plus deletions. |

Refactor terms are `refactor`, `restructure`, `cleanup`, `simplify`, `reorganize`, `rewrite`, `modularize`, and `extract`. Bug terms are `fix`, `bugfix`, `hotfix`, `patch`, `revert`, `regression`, `rollback`, and `bug`. Matching ignores case and uses word boundaries. Each commit counts at most once per rule.

Infrastructure categories are containers, Kubernetes, CI/CD, infrastructure as code, database schemas and migrations, reverse proxies, monorepo tooling, deployment configuration, and architecture documentation. A commit counts once toward the infrastructure commit threshold even when it touches several categories.

## Other archetypes

| Archetype | Default qualification |
| --- | --- |
| Vibe Coder | At least one UTC day with 10–15 observed authored commits, or an explicit AI co-author trailer on an observed authored commit in the user's newest public non-fork project at the cutoff. Badge copy reads “I just know it”. |
| Commit Spammer | More than 100 observed authored commits each in at least 2 repositories. |
| The Collaborator | Submitted reviews or had a PR merge in another owner's repo on at least 4 observed days and on at least a third of their active days. |
| The Steady Builder | At least 8 observed active UTC weeks. The details show the highest consistency level earned: Bronze at 8 weeks, Silver at 16, or Gold at 32. |
| The Undefined | No personality archetype qualifies. “Even GitHub couldn't put you in a box.” |

## Selection and data coverage

The new patterns each calculate a 0–100 score. Their qualifying ratio or pattern strength, amount of supporting activity, and completeness of evidence influence the score. Legacy personality archetypes use established baseline scores. Ties favor more supporting activity, then more complete data, then the archetype ID. The primary and up to four additional archetypes come from the same ranking. Scores are starting heuristics and can be calibrated after launch.

- All archetype evidence comes from the GitHub GraphQL API: no REST or search API calls. One lookup costs a handful of GraphQL points, so one token serves thousands of lookups an hour. [GitHub GraphQL rate limits](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api)
- Public authored commits come from the default-branch history of up to 32 repositories with the user's commit contributions, fetched four repositories per query, and are deduplicated per repository and SHA. Commits are filtered by the user's account ID. Private and inaccessible activity supplies no estimates.
- Timing badges use the browser's time zone, or the `tz` query parameter for direct API calls. Public profiles do not provide their owner's time zone. Commit collection checks the extra UTC boundary days and filters them by local date for the new timing badges. Other recap activity uses the edition's UTC dates.
- Repo inactivity uses observed activity plus the latest repo push and update timestamps. A repo updated after the edition cutoff makes its inactivity status uncertain for that edition. Unknown dates or archive status suppress the badge. Release history comes from each owned repository's release count and earliest release in the same repository list. The proof describes observed inactivity and leaves project completion to the owner.
- Merge Merchant checks the recorded merge actor on public PRs in the user's repositories and up to three public external repos where the recap observed activity, two result pages each. Its verified merge count is a lower bound. The authored count comes from GraphQL PR search. [GitHub pull request fields](https://docs.github.com/en/graphql/reference/pulls)
- Size and language badges use each commit's additions and deletions from GraphQL. A commit's language is its repository's primary language, so a mixed-language repository counts as one language. Lock, generated, and vendored files are not excluded, so commit sizes can read higher than the code written.
- The Architect reads infrastructure terms in commit messages (for example Docker, CI, Kubernetes, Terraform, migrations, deploy), not changed file paths, so it reflects the work people describe.
- When the commit history is incomplete (more than 32 commit repositories, a capped page, or a failed query), commit-based badges are skipped. The app can still show the other badges and the recap.

## Configuration

Set `ARCHETYPE_THRESHOLDS` to a JSON object to override the ten new archetype rules. Omitted values use the defaults. For example:

```dotenv
ARCHETYPE_THRESHOLDS='{"midnight":{"commits":75,"ratio":0.45},"merchant":{"merges":40}}'
```

The supported rule keys and default thresholds are in [the archetype rules](apps/api/src/wrap/archetypes.js). The older patterns and Steady Builder consistency levels are in [the catalog](apps/api/src/wrap/catalog.js).

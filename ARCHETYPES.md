# GitHub Wrapped developer archetypes

The recap awards archetypes for observed GitHub activity in the selected edition. The profile slide shows up to five archetypes, and the share card uses the primary archetype. The recap and story APIs return the same format. Archetypes are for entertainment.

## Activity patterns

| Archetype | Tagline | Default qualification |
| --- | --- | --- |
| Midnight Menace | Production fears you after 2 AM. | At least 50 authored commits, with at least 40% from midnight up to 5 a.m. local time, or at least 12 local commit days with a commit from 10 p.m. up to 5 a.m. on at least 60% of those days. The first route also shows the busiest local commit hour. The second is the former Night Owl rule. |
| Repo Gravekeeper | A few projects went quiet. | Created at least 10 personal, public, unarchived non-forks in the edition. At least 60% of eligible repos have 90 or more days without observed activity and a complete release check that found no public release before the cutoff. Repos younger than 90 days are excluded from the inactivity denominator. |
| Merge Merchant | Your code? Our code. | The user is the verified merge actor on at least 30 PRs, including at least 10 by other people. Verified merges must be at least 1.5 times the number of public PRs the user authored during the edition. |
| Stack Hopper | New framework. New personality. | Measurable language changes span at least 3 repositories and 5 languages. Each qualifying language accounts for at least 5% of the measured changes, and the largest share is at most 50%. |
| One-Trick Pony | If it can't be built in your language, it shouldn't exist. | At least 50 authored commits, with at least 85% of measurable language changes in one language. |
| Weekend Warrior | Monday to Friday is just the loading screen. | At least 50 authored commits, with at least 60% on Saturdays or Sundays across at least 8 distinct local weekends. Saturday and the following Sunday count as one weekend. |
| Refactor Addict | It worked perfectly. So naturally, you rewrote it. | At least 50 authored commits, of which at least 15 and at least 25% match refactoring terms. Authored PR titles matching the same keywords can appear in the proof. |
| Bug Necromancer | Fixed one bug. Resurrected three. | At least 50 authored commits, of which at least 20 and at least 35% match fix, hotfix, regression, or revert terms. This records maintenance activity. |
| The Architect | Your to-do app has seven microservices. | At least 50 authored commits, of which at least 15 and at least 25% change infrastructure or architecture files. At least 3 distinct categories must be present. |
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

- Public authored commits come from the inspected default branches and are deduplicated per repository and SHA. Identifiable bot commits and bot-authored merge candidates are excluded. Private and inaccessible activity supplies no estimates.
- Timing badges use the browser's time zone, or the `tz` query parameter for direct API calls. Public profiles do not provide their owner's time zone. Commit collection checks the extra UTC boundary days and filters them by local date for the new timing badges. Other recap activity uses the edition's UTC dates.
- Repo inactivity uses observed activity plus the latest repo push and update timestamps. A repo updated after the edition cutoff makes its inactivity status uncertain for that edition. Unknown dates or archive status suppress the badge. Only quiet repos with verified release coverage count toward the threshold. The proof describes observed inactivity and leaves project completion to the owner. [GitHub releases API](https://docs.github.com/en/rest/releases/releases#list-releases)
- Merge Merchant checks the recorded merge actor on public PRs in the user's repositories and up to five public external repos where the recap observed activity. It also includes authored external PRs already verified by the story collector. Its verified merge count is a lower bound. The authored count comes from public PR search. Review counts are supplemental and available only with complete review collection. [GitHub pull request fields](https://docs.github.com/en/graphql/reference/pulls)
- File-based badges use measured additions and deletions from actual changed files. Known file extensions determine programming languages. Dependency, generated, build, minified, lock, and binary files are excluded using known paths and the availability of a text patch. Custom generated-file conventions outside those patterns can still affect results. [GitHub commit details](https://docs.github.com/en/rest/commits/commits#get-a-commit)
- The file-detail lookup inspects at most 150 observed commits per recap, within a separate request and time budget. When the commit list or required file details are incomplete, file-based badges are skipped. The app can still show the other badges and the recap.

## Configuration

Set `ARCHETYPE_THRESHOLDS` to a JSON object to override the ten new archetype rules. Omitted values use the defaults. For example:

```dotenv
ARCHETYPE_THRESHOLDS='{"midnight":{"commits":75,"ratio":0.45},"merchant":{"merges":40}}'
```

The supported rule keys and default thresholds are in [the archetype rules](apps/api/src/wrap/archetypes.js). The older patterns and Steady Builder consistency levels are in [the catalog](apps/api/src/wrap/catalog.js).

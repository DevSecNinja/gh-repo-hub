# gh-repo-hub

A personal dashboard to monitor and stay in control of all my active GitHub
repositories.

## Goals

- List all **active** (non-archived) repositories, highlighting those tagged
  `unmanaged`.
- Show the **hosted site** link for each repo (from the repo's homepage /
  details) when one exists.
- Track **Renovate** status per repo: open & pending PRs, and whether Renovate
  is configured correctly vs. where the repo deviates from the expected preset.
- Surface repository health signals such as the **last commit** date and other
  activity indicators.

## Access model

- **Logged out:** shows only my personal, public repositories.
- **Logged in:** additionally shows my private repositories.

## Development approach

This project is built using **GitHub Spec-Driven Development**
([Spec Kit](https://github.com/github/spec-kit)). The workflow lives under
`.specify/` and the Copilot slash-command prompts under `.github/prompts/`:

1. `/speckit.constitution` — establish project principles
2. `/speckit.specify` — create the baseline specification
3. `/speckit.plan` — create the implementation plan
4. `/speckit.tasks` — generate actionable tasks
5. `/speckit.implement` — execute the implementation

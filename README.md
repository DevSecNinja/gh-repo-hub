# gh-repo-hub

A personal, static **showcase** of my active public GitHub projects. It presents
each project (name, description, topics, and a link to its hosted site) as a
portfolio — intentionally without activity statistics.

Built with **GitHub spec-driven development**
([Spec Kit](https://github.com/github/spec-kit)) — see
[`specs/001-repo-dashboard/`](specs/001-repo-dashboard/).

## What it does

- Lists my **public, non-archived** repositories from a prebuilt snapshot.
- Shows my **GitHub profile** (avatar, name, bio, links, follower/repo counts).
- Each card shows **description**, **topics**, **stars**, primary **language**,
  a **site link** (repo Homepage field), and a GitHub link.
- **Search** by name/description/language/topic and **sort** by name (default),
  recent activity, or stars.
- Installable, **offline-capable PWA**; the footer shows the deployed commit.
- Marks repositories carrying the `unmanaged` topic.
- Fully static (Cloudflare Pages) — **no sign-in, no backend, no per-visitor
  GitHub API calls**.

### Deferred to Phase 2 (GitHub App)

Private repositories, configuration-compliance checks, and a Renovate PR
command-center are planned for a later phase built on a fine-grained, read-only
**GitHub App**. See the "Deferred to Phase 2" section in
[`spec.md`](specs/001-repo-dashboard/spec.md).

## How it works

`scripts/generate-snapshot.mjs` runs in CI and writes `data/snapshot.json`
(public, non-archived repos only; validated against
[`data/snapshot.schema.json`](data/snapshot.schema.json)). The static front-end
(`index.html` + `assets/`) renders that snapshot. `scripts/build.mjs` assembles
the deployable `dist/` and stamps the service-worker `__BUILD_ID__`.

## Local development

```bash
mise install          # toolchain (Node + linters)
npm install           # dev deps (vitest, ajv, jsdom, axe-core)
npm run snapshot      # build data/snapshot.json (uses GITHUB_TOKEN if set)
npm run dev           # serve the site at http://localhost:8080
npm test              # run unit + accessibility (axe) tests
npm run build         # assemble dist/ (snapshot + build-id stamp)
```

Set `REPO_OWNER` to build a snapshot for a different owner (defaults to
`DevSecNinja`). Set `GITHUB_TOKEN` to raise API rate limits locally.

## Deployment

Deployed via the reusable `DevSecNinja/.github` `pages.yml` workflow to
**Cloudflare Pages** from a single combined
[`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) (lint + test +
build + deploy + release-please).

### Required repository configuration

- **Secrets**: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
  `RELEASE_PLEASE_APP_PRIVATE_KEY`.
- **Variables**: `RELEASE_PLEASE_APP_ID`.

## Spec-driven workflow

Artifacts live under `specs/001-repo-dashboard/`: `spec.md`, `plan.md`,
`research.md`, `data-model.md`, `contracts/`, `quickstart.md`, and `tasks.md`.
The project constitution is in `.specify/memory/constitution.md`.

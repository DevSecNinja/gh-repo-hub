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

### Authenticated features (Phase 2 — personal access token)

Signing in unlocks an owner/private view **on top of** the public showcase, all
strictly read-only:

- **Your private repos**: paste a **fine-grained, read-only Personal Access Token**
  to additionally see your own _private_, non-archived repositories. The token is
  stored only in your browser's `localStorage` (persists across reloads/restarts
  until you sign out or the token expires/is revoked) and is sent only to the GitHub
  API. GitHub scopes the token to _you_, so a different user pasting their own token
  only ever sees _their own_ repos — never anyone else's.
- **Configuration compliance**: each non-`unmanaged` repo shows a rolled-up badge
  (`Compliant` / `Warning` / `Deviating` / `Unmanaged`) that expands to the
  individual pass/warn/fail/unknown checks (Renovate config, config-sync freshness,
  CODEOWNERS, CI/CD, devcontainer, branch protection, security alerts, …). Compliance
  is computed **client-side at view time**; private data is never persisted.
- **Renovate PR command-center**: aggregates all open `renovate[bot]` PRs across your
  repos with **"needs action"** (not auto-merge and open > 7 days) and **"auto-merge"**
  (`[automerge]` title prefix) filters plus per-repo counts.

The app is **fully static — no backend, no OAuth, no server-side secret**. A strict
Content-Security-Policy limits where the page can send data (only `api.github.com`),
reducing the XSS blast radius of the stored token. See
[`specs/002-authenticated-features/`](specs/002-authenticated-features/).

## How it works

`scripts/generate-snapshot.mjs` runs in CI and writes `data/snapshot.json`
(public, non-archived repos only; validated against
[`data/snapshot.schema.json`](data/snapshot.schema.json)). The static front-end
(`index.html` + `assets/`) renders that snapshot. `scripts/build.mjs` assembles
the deployable `dist/` and stamps the service-worker `__BUILD_ID__`.

The authenticated features layer on top: after the public-first first paint,
`assets/js/auth/init.js` renders the sign-in control and — once you paste a valid
token — loads your private repos, computes compliance client-side, and populates the
Renovate command-center, all in memory only. There is no backend.

## CLI

The dependency-free Node.js CLI provides the same authenticated repository,
compliance, and Renovate insights in a terminal. It uses `GH_TOKEN` or
`GITHUB_TOKEN` when set, otherwise it reuses your existing GitHub CLI
authentication through `gh auth token`.

```bash
npm run cli -- --help
npm run cli                         # all insights
npm run cli -- compliance           # compliance checks
npm run cli -- renovate --json      # machine-readable Renovate insights
npm run cli -- projects --repo DevSecNinja/gh-repo-hub
```

After installing the package, the equivalent executable is `gh-repo-hub`.
All GitHub API requests are read-only. Use a token with the read permissions
listed below; checks without sufficient access are reported as unknown.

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
`DevSecNinja`). Set `GITHUB_TOKEN` to raise API rate limits locally. The
authenticated features need no build-time configuration — you paste your token in
the running app.

## Deployment

[CI/CD](.github/workflows/ci-cd.yml) tests and builds the static site, deploys it
via the reusable `DevSecNinja/.github` `pages.yml` workflow to **Cloudflare Pages**,
and runs release-please. There is no backend to deploy.

[Lint](.github/workflows/lint.yml) runs on pull requests and pushes to `main`,
including Markdown-only changes. Gitleaks checks the pull request's own commits.
[Secret scan](.github/workflows/secret-scan.yml) scans the full history on pushes
to `main`, weekly and on demand, and uploads the results to GitHub code scanning.

### Required repository configuration

- **Secrets**: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
  `AUTOMATION_APP_PRIVATE_KEY`.
- **Variables**: `AUTOMATION_APP_ID`.

There are **no auth deploy secrets** — authentication uses a token you supply at
runtime, held only in your browser.

### Personal access token setup (authenticated features)

Create a **fine-grained** personal access token
([Settings → Developer settings → Fine-grained tokens](https://github.com/settings/personal-access-tokens/new))
scoped to your own account with **read-only** repository permissions and **no write
scopes**:

| Repository permission  | Access    | Used for                                       |
| ---------------------- | --------- | ---------------------------------------------- |
| Metadata               | Read-only | Repo list, names, topics, visibility, homepage |
| Contents               | Read-only | Compliance file-presence checks                |
| Actions                | Read-only | Workflow inventory and latest-run status       |
| Pull requests          | Read-only | Renovate PR command-center                     |
| Administration         | Read-only | Branch-protection check                        |
| Dependabot alerts      | Read-only | Security-alerts check                          |
| Secret scanning alerts | Read-only | Security-alerts check                          |

Paste the token into the app's sign-in control. It is stored only in your browser's
`localStorage` and sent only to `api.github.com`. Revoke it any time on GitHub;
the app treats a rejected token as "sign in again". Checks whose permission you omit
degrade to _unknown_ rather than failing. If Actions access is omitted, Workflows shows
a retryable unavailable state instead of crashing.

## Spec-driven workflow

Artifacts live under `specs/`: the v1 public showcase in
[`specs/001-repo-dashboard/`](specs/001-repo-dashboard/) and the Phase 2
authenticated features in
[`specs/002-authenticated-features/`](specs/002-authenticated-features/) — each with
`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`,
and `tasks.md`. The project constitution is in `.specify/memory/constitution.md`.

## License

[MIT](LICENSE).

// Authenticated-features orchestrator. `initAuth(app)` is dynamically imported by
// main.js AFTER the public-first first paint, so signed-out visitors are never
// blocked by auth code. It renders the sign-in/out control and a token-entry form,
// validates a pasted or restored PAT via a read-only `GET /user`, and — when the
// token is valid — loads the signed-in user's own private repos, computes
// compliance client-side, and populates the Renovate command-center. The token is
// held only in localStorage; all private data lives in memory only
// (FR-203/FR-210). Fully static — no backend, no OAuth (contracts/pat-auth.md).

import { getSession, saveSession, clearSession, onSignOut } from "./session.js";
import { createGitHubClient } from "../github/client.js";
import { buildEvidence } from "../compliance/evidence.js";
import { evaluateRepository } from "../compliance/engine.js";
import { renderComplianceBadge } from "../ui/compliance-badge.js";
import { renderAuthControls } from "../ui/auth-controls.js";
import { renderTokenEntry } from "../ui/token-entry.js";
import { classifyAll, renderRenovateCenter } from "../ui/renovate-center.js";
import { RENOVATE_BOT_LOGIN } from "../config.js";

const RENOVATE_CONFIG_PATHS = [
  "renovate.json5",
  "renovate.json",
  ".github/renovate.json5",
  ".github/renovate.json",
  ".renovaterc.json",
];

async function firstFileText(client, owner, repo, paths) {
  const { decodeContent } = await import("../compliance/evidence.js");
  for (const path of paths) {
    const content = await client.getFileContent(owner, repo, path);
    if (content) {
      const text = decodeContent(content);
      if (text) return text;
    }
  }
  return null;
}

/** Gather the compliance evidence for one repository via read-only reads. */
async function gatherEvidence(client, repo) {
  const [owner, name] = repo.fullName.split("/");
  const [tree, renovateConfigText, devcontainerText, configSyncLatestRunAt, issues] =
    await Promise.all([
      client.getRepoTree(owner, name, repo.defaultBranch || "HEAD"),
      firstFileText(client, owner, name, RENOVATE_CONFIG_PATHS),
      firstFileText(client, owner, name, [".devcontainer/devcontainer.json", ".devcontainer.json"]),
      client.getLatestWorkflowRun(owner, name, "config-sync.yml"),
      client.listIssues(owner, name),
    ]);

  const hasDependencyDashboard = (issues || []).some(
    (issue) => typeof issue.title === "string" && /dependency dashboard/i.test(issue.title),
  );

  const [protection, dependabot, secretScanning] = await Promise.all([
    client.getBranchProtection(owner, name, repo.defaultBranch || "main"),
    client.getDependabotAlerts(owner, name),
    client.getSecretScanningAlerts(owner, name),
  ]);

  let openSecurityAlertCount;
  if (dependabot === null && secretScanning === null) {
    openSecurityAlertCount = undefined; // insufficient access → unknown
  } else {
    openSecurityAlertCount = (dependabot?.length || 0) + (secretScanning?.length || 0);
  }

  return buildEvidence({
    tree,
    renovateConfigText,
    devcontainerText,
    configSyncLatestRunAt,
    hasDependencyDashboard,
    branchProtected: protection === null ? undefined : Boolean(protection),
    openSecurityAlertCount,
  });
}

/** Run async tasks with a small concurrency limit to respect rate limits. */
async function pool(items, limit, worker) {
  const results = [];
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      results[current] = await worker(items[current], current);
    }
  });
  await Promise.all(runners);
  return results;
}

async function loadCompliance(app, client, repos) {
  const context = { authenticated: true };
  const map = {};
  await pool(repos, 4, async (repo) => {
    try {
      const evidence = repo.isUnmanaged ? {} : await gatherEvidence(client, repo);
      const compliance = evaluateRepository(repo, evidence, context);
      map[repo.fullName] = renderComplianceBadge(compliance, repo.name);
    } catch {
      /* a single repo failing must not break the rest */
    }
  });
  app.setComplianceBadges(map);
}

async function loadRenovate(app, client, repos) {
  const prs = [];
  await pool(repos, 4, async (repo) => {
    const [owner, name] = repo.fullName.split("/");
    const open = await client.listOpenPullRequests(owner, name);
    for (const pr of open || []) {
      const author = pr.user?.login;
      if (author !== RENOVATE_BOT_LOGIN) continue;
      prs.push({
        repoFullName: repo.fullName,
        number: pr.number,
        title: pr.title,
        url: pr.html_url,
        createdAt: pr.created_at,
      });
    }
  });

  const classified = classifyAll(prs);
  let filter = "all";
  app.renderRenovate(renderRenovateCenter(classified, { filter }));
  app.els.renovateCenter?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-renovate-filter]");
    if (!btn) return;
    filter = btn.dataset.renovateFilter;
    app.renderRenovate(renderRenovateCenter(classified, { filter }));
  });
}

/** Load everything gated behind an authenticated session. */
async function loadAuthenticated(app, token) {
  const client = createGitHubClient({ token });
  app.setAuthenticated(true);

  const { repositories } = await client.listOwnerRepositories();
  const privateRepos = repositories.filter((r) => r.visibility === "private");
  app.setPrivateRepos(privateRepos);

  // The set of repos to score/aggregate: the owner's public snapshot + the
  // signed-in user's own private repos (all in memory only).
  const visible = [...app.state.publicRepos, ...privateRepos];

  // Background enrichment — the repo grid is already visible; badges/PRs fill in.
  loadCompliance(app, client, visible).catch(() => {});
  loadRenovate(app, client, visible).catch(() => {});
}

/**
 * Validate a PAT with a read-only GET /user call.
 * @returns {Promise<{ ok: boolean, login?: string, status?: number }>}
 */
async function validateToken(token) {
  const client = createGitHubClient({ token });
  const result = await client.get("/user");
  if (result.ok && result.data?.login) {
    return { ok: true, login: result.data.login };
  }
  return { ok: false, status: result.status };
}

/**
 * Wire authenticated features: sign-in/out control, PAT entry + validation, and
 * (when authenticated) private-data loading. Fully static; safe no-op UX when the
 * user is signed out.
 * @param {object} app The app surface exposed by main.js.
 */
export async function initAuth(app) {
  const authEl = app.els.authControls;

  function renderControls(extra = {}) {
    if (!authEl) return;
    const session = getSession();
    authEl.innerHTML = renderAuthControls({
      authenticated: Boolean(session),
      userLogin: session?.userLogin || null,
      available: true,
      ...extra,
    });
  }

  function openEntry(extra = {}) {
    if (!authEl) return;
    authEl.innerHTML = renderTokenEntry(extra);
    authEl.querySelector("#pat-input")?.focus();
  }

  async function submitToken(token) {
    if (!token || token.trim() === "") {
      openEntry({ message: "Please paste a token." });
      return;
    }
    openEntry({ busy: true });
    const result = await validateToken(token.trim());
    if (!result.ok) {
      const message =
        result.status === 401
          ? "That token was rejected. Check it's a valid, read-only token."
          : "Could not validate the token. Please try again.";
      openEntry({ message });
      return;
    }
    saveSession({ token: token.trim(), userLogin: result.login });
    renderControls();
    try {
      await loadAuthenticated(app, token.trim());
    } catch (error) {
      console.warn("Failed to load authenticated data:", error);
      renderControls({ message: "Could not load your private data." });
    }
  }

  authEl?.addEventListener("click", (e) => {
    const action = e.target.closest("[data-auth-action]")?.dataset.authAction;
    if (action === "sign-in") {
      openEntry();
    } else if (action === "sign-out") {
      clearSession();
    } else if (e.target.closest("[data-token-cancel]")) {
      renderControls();
    }
  });

  authEl?.addEventListener("submit", (e) => {
    const form = e.target.closest("[data-token-entry]");
    if (!form) return;
    e.preventDefault();
    const input = form.querySelector("#pat-input");
    submitToken(input?.value || "");
  });

  onSignOut(() => {
    app.setAuthenticated(false);
    renderControls();
  });

  renderControls();

  // Restore a previously stored token: validate it before trusting it.
  const session = getSession();
  if (session?.token) {
    const result = await validateToken(session.token);
    if (!result.ok) {
      // Expired / revoked → clear and degrade to public (FR-218).
      clearSession();
      renderControls(result.status === 401 ? { message: "Session expired. Please sign in again." } : {});
      return;
    }
    saveSession({ token: session.token, userLogin: result.login });
    renderControls();
    try {
      await loadAuthenticated(app, session.token);
      renderControls();
    } catch (error) {
      console.warn("Failed to load authenticated data:", error);
      renderControls({ message: "Could not load your private data." });
    }
  }

}

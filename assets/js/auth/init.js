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
  const statusMap = {};
  await pool(repos, 4, async (repo) => {
    try {
      const evidence = repo.isUnmanaged ? {} : await gatherEvidence(client, repo);
      const compliance = evaluateRepository(repo, evidence, context);
      // Store the raw evaluation object; the UI renders badges/deviations from it.
      map[repo.fullName] = compliance;
      statusMap[repo.fullName] = compliance.status;
    } catch {
      /* a single repo failing must not break the rest */
    }
  });
  app.setComplianceBadges(map, statusMap);
}

/** Re-render the Renovate command-center from the current view state. */
function renderRenovateView(app) {
  const { classified, filter, repo } = app._renovate;
  app.renderRenovate(renderRenovateCenter(classified, { filter, repo }));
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

  // Keep the active status/repo filters across reloads; only swap the data.
  app._renovate.classified = classifyAll(prs);
  renderRenovateView(app);
}

/** Load everything gated behind an authenticated session. */
async function loadAuthenticated(app, token) {
  const client = createGitHubClient({ token });
  app.setAuthenticated(true);

  app.setStatus?.("Syncing your repositories…");
  const { repositories } = await client.listOwnerRepositories();
  const privateRepos = repositories.filter((r) => r.visibility === "private");
  app.setPrivateRepos(privateRepos);

  // The set of repos to score/aggregate: the owner's public snapshot + the
  // signed-in user's own private repos (all in memory only).
  const visible = [...app.state.publicRepos, ...privateRepos];

  // Compliance/deviations are only meaningful for the showcase owner's repos
  // (e.g. DevSecNinja/*), so a signed-in visitor's own private repos are not
  // scored. Fall back to scoring everything if the owner is unknown.
  const ownerLogin = String(app.state.ownerLogin || "").toLowerCase();
  const ownedVisible = ownerLogin
    ? visible.filter((r) => String(r.fullName || "").split("/")[0].toLowerCase() === ownerLogin)
    : visible;

  // Expose targeted reloads so the Projects/Renovate refresh buttons can re-run
  // live sync without a full page reload (US2).
  app.reloadAuthenticated = () => loadAuthenticated(app, token);
  app.reloadRenovate = () =>
    loadRenovate(app, createGitHubClient({ token }), [...app.state.publicRepos, ...app.state.privateRepos]);

  // Background enrichment — the repo grid is already visible; badges/PRs fill in.
  app.setStatus?.("Evaluating compliance & Renovate PRs…");
  Promise.all([
    loadCompliance(app, client, ownedVisible).catch(() => {}),
    loadRenovate(app, client, visible).catch(() => {}),
  ]).then(() => {
    const when = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    app.setStatus?.(`Synced · ${when}`);
  });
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

  // Renovate command-center view state persists across live reloads so the
  // active status/repo filters survive a refresh (US2).
  if (!app._renovate) app._renovate = { classified: [], filter: "all", repo: null };

  // Attach the Renovate filter/repo click handling once — the list HTML is
  // re-rendered on every filter change and refresh, but this delegated listener
  // on the stable container survives, avoiding duplicate handlers.
  app.els.renovateCenter?.addEventListener("click", (e) => {
    const filterBtn = e.target.closest("[data-renovate-filter]");
    if (filterBtn) {
      app._renovate.filter = filterBtn.dataset.renovateFilter;
      renderRenovateView(app);
      return;
    }
    const repoBtn = e.target.closest("[data-renovate-repo]");
    if (repoBtn) {
      const next = repoBtn.dataset.renovateRepo;
      // Toggle the repo filter off when re-clicking the active repo.
      app._renovate.repo = app._renovate.repo === next ? null : next;
      renderRenovateView(app);
    }
  });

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
    // Drop live-sync capability and Renovate state on sign-out/expiry.
    app.reloadAuthenticated = undefined;
    app.reloadRenovate = undefined;
    app._renovate = { classified: [], filter: "all", repo: null };
    app.setStatus?.("");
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

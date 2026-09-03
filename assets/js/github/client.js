// Live authenticated, READ-ONLY GitHub API client.
//
// Design invariants (Constitution Principle IV, FR-204, SC-206):
//   - Every request is issued with the `GET` method. There is no code path that
//     sends POST/PUT/PATCH/DELETE, and the client exposes NO write/state-changing
//     method. This is asserted by tests/readonly-access.test.js.
//   - The client is token-consuming (token is injected) and has NO dependency on
//     the session store — callers pass a token they obtained however they like.
//   - Rate-limit / partial-failure handling: reads that fail (rate limit, 403/404
//     insufficient access) surface as `null`/flagged results rather than throwing,
//     so the dashboard can show what it can and flag incomplete data (FR-219).

import { GITHUB_API_BASE } from "../config.js";

const READ_ONLY_METHOD = "GET";

/** Parse the RFC 5988 `Link` header into a map of rel → url. */
function parseLinkHeader(header) {
  const links = {};
  if (!header) return links;
  for (const part of header.split(",")) {
    const match = part.match(/<([^>]+)>;\s*rel="([^"]+)"/);
    if (match) links[match[2]] = match[1];
  }
  return links;
}

function buildUrl(apiBase, path, params) {
  const url = new URL(path.startsWith("http") ? path : `${apiBase}${path}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/**
 * Create a read-only GitHub API client.
 * @param {object} options
 * @param {string} options.token Read-only user-to-server access token (bearer).
 * @param {typeof fetch} [options.fetchImpl] Injectable fetch (for tests).
 * @param {string} [options.apiBase] API base URL.
 * @param {() => void} [options.onUnauthorized] Called when GitHub returns 401.
 */
export function createGitHubClient({
  token,
  fetchImpl = fetch,
  apiBase = GITHUB_API_BASE,
  onUnauthorized,
} = {}) {
  function notifyUnauthorized(status) {
    if (status !== 401 || typeof onUnauthorized !== "function") return;
    try {
      onUnauthorized();
    } catch {
      /* session cleanup must not change the read result */
    }
  }

  function headers() {
    return {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    };
  }

  /**
   * Issue a single read-only GET request. Returns a normalised result object
   * and NEVER throws on HTTP errors, so callers can degrade gracefully.
   * @returns {Promise<{ ok: boolean, status: number, data: any, rateLimited: boolean }>}
   */
  async function get(path, { params } = {}) {
    const url = buildUrl(apiBase, path, params);
    let response;
    try {
      response = await fetchImpl(url, { method: READ_ONLY_METHOD, headers: headers() });
    } catch {
      return { ok: false, status: 0, data: null, rateLimited: false };
    }
    notifyUnauthorized(response.status);
    const rateLimited =
      response.status === 429 ||
      (response.status === 403 && response.headers?.get?.("x-ratelimit-remaining") === "0");
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return { ok: response.ok, status: response.status, data, rateLimited };
  }

  /**
   * Follow `Link: rel="next"` pagination, aggregating array pages. Stops and
   * flags the result as incomplete on the first failing page (FR-219).
   * @returns {Promise<{ items: any[], incomplete: boolean, rateLimited: boolean }>}
   */
  async function paginate(path, { params } = {}) {
    const items = [];
    let nextUrl = buildUrl(apiBase, path, { per_page: 100, ...params });
    let incomplete = false;
    let rateLimited = false;

    while (nextUrl) {
      let response;
      try {
        response = await fetchImpl(nextUrl, { method: READ_ONLY_METHOD, headers: headers() });
      } catch {
        incomplete = true;
        break;
      }
      notifyUnauthorized(response.status);
      if (response.status === 429 || response.status === 403) {
        rateLimited = response.status === 429 ||
          response.headers?.get?.("x-ratelimit-remaining") === "0";
        incomplete = true;
        break;
      }
      if (!response.ok) {
        incomplete = true;
        break;
      }
      let page = null;
      try {
        page = await response.json();
      } catch {
        incomplete = true;
        break;
      }
      if (Array.isArray(page)) items.push(...page);
      const links = parseLinkHeader(response.headers?.get?.("link"));
      nextUrl = links.next || null;
    }

    return { items, incomplete, rateLimited };
  }

  const client = {
    // Low-level read-only primitives. Read methods are attached to this object
    // by the feature modules (listOwnerRepositories, evidence reads, PR reads).
    get,
    paginate,

    /**
     * List the SIGNED-IN user's own repositories (public + private they can
     * access), including archived ones (surfaced in the UI but hidden by default
     * via the "archived" hide tag). Maps to the data-model.md Repository shape.
     * @returns {Promise<{ repositories: object[], incomplete: boolean }>}
     */
    async listOwnerRepositories() {
      const { items, incomplete } = await paginate("/user/repos", {
        affiliation: "owner",
        sort: "full_name",
      });
      const repositories = items
        .filter((r) => r)
        .map(mapAuthenticatedRepository);
      return { repositories, incomplete };
    },

    // --- Compliance-evidence reads (all read-only; null/[] on failure) ---

    /** Recursive Git tree of a ref → raw Trees API response, or null. */
    async getRepoTree(owner, repo, ref) {
      const result = await get(`/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}`, {
        params: { recursive: 1 },
      });
      return result.ok ? result.data : null;
    },

    /** Raw Contents API response for a path, or null (404 on absence). */
    async getFileContent(owner, repo, path) {
      const result = await get(`/repos/${owner}/${repo}/contents/${path}`);
      return result.ok ? result.data : null;
    },

    /** Actions workflows list, or [] on failure. */
    async listWorkflows(owner, repo) {
      const result = await get(`/repos/${owner}/${repo}/actions/workflows`);
      return result.ok && result.data ? result.data.workflows || [] : [];
    },

    /**
     * Fully paginated Actions workflow inventory with explicit partial/failure
     * state. Kept separate from listWorkflows so its existing contract remains
     * unchanged.
     */
    async listWorkflowInventory(owner, repo) {
      const workflows = [];
      let successfulPages = 0;
      let nextUrl = buildUrl(
        apiBase,
        `/repos/${owner}/${repo}/actions/workflows`,
        { per_page: 100 },
      );

      while (nextUrl) {
        let response;
        try {
          response = await fetchImpl(nextUrl, {
            method: READ_ONLY_METHOD,
            headers: headers(),
          });
        } catch {
          return {
            workflows,
            incomplete: true,
            unavailable: successfulPages === 0,
          };
        }

        notifyUnauthorized(response.status);
        if (!response.ok) {
          return {
            workflows,
            incomplete: true,
            unavailable: successfulPages === 0,
          };
        }

        let page;
        try {
          page = await response.json();
        } catch {
          return {
            workflows,
            incomplete: true,
            unavailable: successfulPages === 0,
          };
        }

        if (Array.isArray(page?.workflows)) workflows.push(...page.workflows);
        successfulPages += 1;
        const links = parseLinkHeader(response.headers?.get?.("link"));
        nextUrl = links.next || null;
      }

      return { workflows, incomplete: false, unavailable: false };
    },

    /** ISO datetime of the latest run of a workflow file, or null. */
    async getLatestWorkflowRun(owner, repo, workflowFile) {
      const result = await get(
        `/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(workflowFile)}/runs`,
        { params: { per_page: 1 } },
      );
      const run = result.ok ? result.data?.workflow_runs?.[0] : null;
      return run?.created_at ?? null;
    },

    /**
     * Latest run details with "never run" kept distinct from an unavailable
     * read. The classifier adds the derived isLatestFailed flag.
     */
    async getWorkflowRunSummary(owner, repo, workflowId) {
      const result = await get(
        `/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(workflowId)}/runs`,
        { params: { per_page: 1 } },
      );
      if (!result.ok) return { available: false, run: null };
      const run = result.data?.workflow_runs?.[0];
      if (!run) return { available: true, run: null };
      return {
        available: true,
        run: {
          event: run.event ?? null,
          status: run.status ?? null,
          conclusion: run.conclusion ?? null,
          startedAt: run.run_started_at ?? run.created_at ?? null,
          url: run.html_url ?? null,
        },
      };
    },

    /** Open issues (used to detect the Renovate Dependency Dashboard), or []. */
    async listIssues(owner, repo) {
      const { items } = await paginate(`/repos/${owner}/${repo}/issues`, { state: "open" });
      return items;
    },

    /** Branch protection object, or null on 403/404 (auth-gated / insufficient). */
    async getBranchProtection(owner, repo, branch) {
      const result = await get(
        `/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}/protection`,
      );
      return result.ok ? result.data : null;
    },

    /** Open Dependabot alerts, or null on 403/404 (insufficient access). */
    async getDependabotAlerts(owner, repo) {
      const result = await get(`/repos/${owner}/${repo}/dependabot/alerts`, {
        params: { state: "open", per_page: 100 },
      });
      return result.ok && Array.isArray(result.data) ? result.data : null;
    },

    /** Open secret-scanning alerts, or null on 403/404 (insufficient access). */
    async getSecretScanningAlerts(owner, repo) {
      const result = await get(`/repos/${owner}/${repo}/secret-scanning/alerts`, {
        params: { state: "open", per_page: 100 },
      });
      return result.ok && Array.isArray(result.data) ? result.data : null;
    },

    // --- Renovate PR reads ---

    /** Open pull requests for a repo, or [] on failure. */
    async listOpenPullRequests(owner, repo) {
      const { items } = await paginate(`/repos/${owner}/${repo}/pulls`, { state: "open" });
      return items;
    },
  };

  return client;
}

/**
 * Map a raw GitHub API repository object to the data-model.md Repository shape
 * used by the authenticated views and the compliance engine.
 * @param {object} repo
 */
export function mapAuthenticatedRepository(repo) {
  const homepage =
    typeof repo.homepage === "string" && repo.homepage.trim() !== ""
      ? repo.homepage.trim()
      : null;
  const topics = Array.isArray(repo.topics) ? repo.topics : [];
  return {
    name: repo.name,
    fullName: repo.full_name,
    visibility: repo.private === true ? "private" : "public",
    archived: repo.archived === true,
    description: repo.description || null,
    homepage,
    topics,
    defaultBranch: repo.default_branch,
    lastPushAt: repo.pushed_at,
    license: repo.license?.spdx_id ?? repo.license?.key ?? null,
    stars: typeof repo.stargazers_count === "number" ? repo.stargazers_count : 0,
    language: repo.language || null,
    isFork: repo.fork === true,
    isUnmanaged: topics.includes("unmanaged"),
  };
}

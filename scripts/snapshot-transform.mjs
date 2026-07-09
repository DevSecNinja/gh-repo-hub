// Pure, testable transforms that shape GitHub API repository objects into the
// PublicSnapshot form (see specs/001-repo-dashboard/data-model.md).
// No I/O here — the builder (generate-snapshot.mjs) handles fetching.

/**
 * @param {string[]|undefined} topics
 * @returns {boolean} Whether the repo carries the `unmanaged` topic.
 */
export function isUnmanaged(topics) {
  return Array.isArray(topics) && topics.includes("unmanaged");
}

/**
 * Map a single GitHub API repo object to a PublicRepository.
 * `lastCommitAt` may be pre-attached by the builder; otherwise null.
 * @param {object} repo
 */
export function mapRepository(repo) {
  const homepage =
    typeof repo.homepage === "string" && repo.homepage.trim() !== ""
      ? repo.homepage.trim()
      : null;

  return {
    name: repo.name,
    fullName: repo.full_name,
    description: repo.description || null,
    homepage,
    topics: Array.isArray(repo.topics) ? repo.topics : [],
    defaultBranch: repo.default_branch,
    lastCommitAt: repo.lastCommitAt ?? null,
    lastPushAt: repo.pushed_at,
    license: repo.license?.spdx_id ?? repo.license?.key ?? null,
  };
}

/**
 * Build the public snapshot: keep only public, non-archived repos, map them,
 * and sort by most-recently pushed.
 * @param {object[]} repos Raw GitHub API repo objects (optionally enriched with lastCommitAt).
 * @param {Date} [now]
 * @returns {{ generatedAt: string, repositories: object[] }}
 */
export function buildSnapshot(repos, now = new Date()) {
  const repositories = repos
    .filter(
      (r) =>
        r &&
        r.archived === false &&
        (r.visibility === "public" || r.private === false),
    )
    .map(mapRepository)
    .sort((a, b) => (b.lastPushAt || "").localeCompare(a.lastPushAt || ""));

  return { generatedAt: now.toISOString(), repositories };
}

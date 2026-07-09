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
    lastPushAt: repo.pushed_at,
    license: repo.license?.spdx_id ?? repo.license?.key ?? null,
    stars: typeof repo.stargazers_count === "number" ? repo.stargazers_count : 0,
    language: repo.language || null,
    isFork: repo.fork === true,
  };
}

/**
 * Map a GitHub API user object to the showcase profile shape.
 * @param {object|null} user
 * @returns {object|null}
 */
export function mapProfile(user) {
  if (!user || typeof user !== "object") return null;
  return {
    login: user.login,
    name: user.name || user.login,
    bio: user.bio || null,
    avatarUrl: user.avatar_url || null,
    htmlUrl: user.html_url || null,
    company: user.company || null,
    location: user.location || null,
    blog: user.blog ? String(user.blog).trim() || null : null,
    followers: typeof user.followers === "number" ? user.followers : 0,
    publicRepos: typeof user.public_repos === "number" ? user.public_repos : 0,
  };
}

/**
 * Build the public snapshot: keep only public, non-archived repos, map them,
 * and sort by name (the default showcase order).
 * @param {object[]} repos Raw GitHub API repo objects (optionally enriched with lastCommitAt).
 * @param {object|null} [profile] Raw GitHub API user object for the owner.
 * @param {Date} [now]
 * @returns {{ generatedAt: string, profile: object|null, repositories: object[] }}
 */
export function buildSnapshot(repos, profile = null, now = new Date()) {
  const all = repos || [];
  const isPublic = (r) => r && (r.visibility === "public" || r.private === false);

  const repositories = all
    .filter((r) => isPublic(r) && r.archived === false)
    .map(mapRepository)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

  const archivedCount = all.filter((r) => isPublic(r) && r.archived === true).length;

  const mappedProfile = mapProfile(profile);
  if (mappedProfile) mappedProfile.archivedCount = archivedCount;

  return { generatedAt: now.toISOString(), profile: mappedProfile, repositories };
}

// Pure, testable sorting and searching for the showcase.

/** Supported sort keys. `name` is the default. */
export const SORT_KEYS = ["name", "activity", "stars"];

/**
 * Return a new array of repos sorted by the given key.
 * - name: alphabetical (A→Z), case-insensitive
 * - activity: most-recently pushed first
 * - stars: most stars first (ties broken by name)
 * @param {object[]} repos
 * @param {string} key
 * @returns {object[]}
 */
export function sortRepos(repos, key = "name") {
  const list = [...(repos || [])];
  switch (key) {
    case "activity":
      return list.sort((a, b) => (b.lastPushAt || "").localeCompare(a.lastPushAt || ""));
    case "stars":
      return list.sort(
        (a, b) =>
          (b.stars || 0) - (a.stars || 0) ||
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
    case "name":
    default:
      return list.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
  }
}

/**
 * Case-insensitive filter over repo name, description, topics, and language.
 * @param {object[]} repos
 * @param {string} query
 * @returns {object[]}
 */
export function filterRepos(repos, query) {
  const q = (query || "").trim().toLowerCase();
  if (q === "") return [...(repos || [])];
  return (repos || []).filter((r) => {
    const haystack = [
      r.name,
      r.description,
      r.language,
      ...(Array.isArray(r.topics) ? r.topics : []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

/** Valid "hide by tag" values (paired opposites across three axes). */
export const HIDE_TAG_VALUES = [
  "private",
  "public",
  "deviating",
  "non-deviating",
  "unmanaged",
  "managed",
  "archived",
];

/**
 * Hide repositories matching any of the selected tags. A repo is removed when it
 * matches at least one active hide tag. Compliance-based tags (deviating /
 * non-deviating) rely on the per-repo compliance status, which only exists for
 * the authenticated view; repos without a known status are unaffected by those.
 * @param {object[]} repos
 * @param {Iterable<string>} hiddenTags Active tags to hide.
 * @param {Record<string,string>} [statusByFullName] Compliance status per repo.
 * @returns {object[]}
 */
export function filterByHiddenTags(repos, hiddenTags, statusByFullName = {}) {
  const hide = hiddenTags instanceof Set ? hiddenTags : new Set(hiddenTags || []);
  if (hide.size === 0) return [...(repos || [])];
  return (repos || []).filter((r) => {
    const isPrivate = r.visibility === "private";
    const status = statusByFullName[r.fullName];
    const isUnmanaged =
      (Array.isArray(r.topics) && r.topics.includes("unmanaged")) || status === "Unmanaged";

    if (hide.has("private") && isPrivate) return false;
    if (hide.has("public") && !isPrivate) return false;
    if (hide.has("archived") && r.archived === true) return false;
    if (hide.has("unmanaged") && isUnmanaged) return false;
    if (hide.has("managed") && !isUnmanaged) return false;
    if (hide.has("deviating") && status === "Deviating") return false;
    // "non-deviating" = evaluated to a non-deviating status (Compliant / Warning /
    // Unmanaged); repos without a compliance status are left untouched.
    if (hide.has("non-deviating") && status && status !== "Deviating") return false;
    return true;
  });
}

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

/** Valid "hide by tag" values (paired opposites across two axes, plus archived). */
export const HIDE_TAG_VALUES = [
  "private",
  "public",
  "unmanaged",
  "managed",
  "archived",
];

/**
 * Hide repositories matching any of the selected tags. A repo is removed when it
 * matches at least one active hide tag.
 * @param {object[]} repos
 * @param {Iterable<string>} hiddenTags Active tags to hide.
 * @returns {object[]}
 */
export function filterByHiddenTags(repos, hiddenTags) {
  const hide = hiddenTags instanceof Set ? hiddenTags : new Set(hiddenTags || []);
  if (hide.size === 0) return [...(repos || [])];
  return (repos || []).filter((r) => {
    const isPrivate = r.visibility === "private";
    const isUnmanaged = Array.isArray(r.topics) && r.topics.includes("unmanaged");

    if (hide.has("private") && isPrivate) return false;
    if (hide.has("public") && !isPrivate) return false;
    if (hide.has("archived") && r.archived === true) return false;
    if (hide.has("unmanaged") && isUnmanaged) return false;
    if (hide.has("managed") && !isUnmanaged) return false;
    return true;
  });
}

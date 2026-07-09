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

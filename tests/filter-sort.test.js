import { describe, it, expect } from "vitest";
import {
  sortRepos,
  filterRepos,
  filterByHiddenTags,
  SORT_KEYS,
  HIDE_TAG_VALUES,
} from "../assets/js/filter-sort.js";

const repos = [
  { name: "beta", description: "the second", topics: ["cli"], language: "Go", stars: 3, lastPushAt: "2026-05-01T00:00:00Z" },
  { name: "Alpha", description: "the first", topics: ["web"], language: "TypeScript", stars: 10, lastPushAt: "2026-01-01T00:00:00Z" },
  { name: "gamma", description: "third thing", topics: [], language: null, stars: 10, lastPushAt: "2026-09-01T00:00:00Z" },
];

describe("sortRepos", () => {
  it("sorts by name case-insensitively by default", () => {
    expect(sortRepos(repos).map((r) => r.name)).toEqual(["Alpha", "beta", "gamma"]);
  });

  it("sorts by activity (most recent push first)", () => {
    expect(sortRepos(repos, "activity").map((r) => r.name)).toEqual([
      "gamma",
      "beta",
      "Alpha",
    ]);
  });

  it("sorts by stars desc, breaking ties by name", () => {
    expect(sortRepos(repos, "stars").map((r) => r.name)).toEqual([
      "Alpha",
      "gamma",
      "beta",
    ]);
  });

  it("does not mutate the input", () => {
    const copy = [...repos];
    sortRepos(repos, "stars");
    expect(repos).toEqual(copy);
  });

  it("exposes the supported keys", () => {
    expect(SORT_KEYS).toEqual(["name", "activity", "stars"]);
  });
});

describe("filterRepos", () => {
  it("returns all repos for an empty query", () => {
    expect(filterRepos(repos, "").length).toBe(3);
    expect(filterRepos(repos, "   ").length).toBe(3);
  });

  it("matches on name, description, language, and topics (case-insensitive)", () => {
    expect(filterRepos(repos, "alpha").map((r) => r.name)).toEqual(["Alpha"]);
    expect(filterRepos(repos, "first").map((r) => r.name)).toEqual(["Alpha"]);
    expect(filterRepos(repos, "go").map((r) => r.name)).toEqual(["beta"]);
    expect(filterRepos(repos, "cli").map((r) => r.name)).toEqual(["beta"]);
  });

  it("returns an empty list when nothing matches", () => {
    expect(filterRepos(repos, "zzz")).toEqual([]);
  });
});

describe("filterByHiddenTags", () => {
  const tagged = [
    { name: "pub-managed", fullName: "o/pub-managed", topics: [] },
    { name: "priv-managed", fullName: "o/priv-managed", topics: [], visibility: "private" },
    { name: "pub-unmanaged", fullName: "o/pub-unmanaged", topics: ["unmanaged"] },
  ];
  const status = {
    "o/pub-managed": "Deviating",
    "o/priv-managed": "Compliant",
    "o/pub-unmanaged": "Unmanaged",
  };

  it("returns all repos when no tags are hidden", () => {
    expect(filterByHiddenTags(tagged, [], status).length).toBe(3);
    expect(filterByHiddenTags(tagged, new Set(), status).length).toBe(3);
  });

  it("hides private and public repos by visibility", () => {
    expect(filterByHiddenTags(tagged, ["private"], status).map((r) => r.name)).toEqual([
      "pub-managed",
      "pub-unmanaged",
    ]);
    expect(filterByHiddenTags(tagged, ["public"], status).map((r) => r.name)).toEqual([
      "priv-managed",
    ]);
  });

  it("hides unmanaged (topic or status) and managed repos", () => {
    expect(filterByHiddenTags(tagged, ["unmanaged"], status).map((r) => r.name)).toEqual([
      "pub-managed",
      "priv-managed",
    ]);
    expect(filterByHiddenTags(tagged, ["managed"], status).map((r) => r.name)).toEqual([
      "pub-unmanaged",
    ]);
  });

  it("hides deviating and non-deviating repos by compliance status", () => {
    expect(filterByHiddenTags(tagged, ["deviating"], status).map((r) => r.name)).toEqual([
      "priv-managed",
      "pub-unmanaged",
    ]);
    // non-deviating = a known status that isn't Deviating (Compliant, Unmanaged…)
    expect(filterByHiddenTags(tagged, ["non-deviating"], status).map((r) => r.name)).toEqual([
      "pub-managed",
    ]);
  });

  it("leaves compliance-based tags inert when no status is known (signed out)", () => {
    expect(filterByHiddenTags(tagged, ["deviating", "non-deviating"], {}).length).toBe(3);
  });

  it("removes a repo matching any one of several hidden tags", () => {
    expect(
      filterByHiddenTags(tagged, ["private", "unmanaged"], status).map((r) => r.name),
    ).toEqual(["pub-managed"]);
  });

  it("hides archived repos when the archived tag is active", () => {
    const repos = [
      { name: "active", fullName: "o/active", topics: [], archived: false },
      { name: "old", fullName: "o/old", topics: [], archived: true },
    ];
    expect(filterByHiddenTags(repos, ["archived"], {}).map((r) => r.name)).toEqual(["active"]);
    expect(filterByHiddenTags(repos, [], {}).length).toBe(2);
  });

  it("exposes the supported hide-tag values", () => {
    expect(HIDE_TAG_VALUES).toEqual([
      "private",
      "public",
      "deviating",
      "non-deviating",
      "unmanaged",
      "managed",
      "archived",
    ]);
  });
});

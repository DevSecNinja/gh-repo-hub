import { describe, it, expect } from "vitest";
import { sortRepos, filterRepos, SORT_KEYS } from "../assets/js/filter-sort.js";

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

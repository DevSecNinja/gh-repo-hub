import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import Ajv from "ajv";
import {
  buildSnapshot,
  mapRepository,
  mapProfile,
  isUnmanaged,
} from "../scripts/snapshot-transform.mjs";

const schema = JSON.parse(readFileSync(new URL("../data/snapshot.schema.json", import.meta.url)));

const fixtures = [
  {
    name: "public-app",
    full_name: "DevSecNinja/public-app",
    description: "A public app",
    homepage: "https://example.com",
    topics: ["pwa", "unmanaged"],
    default_branch: "main",
    visibility: "public",
    private: false,
    archived: false,
    pushed_at: "2026-06-01T10:00:00Z",
    lastCommitAt: "2026-06-01T09:59:00Z",
    license: { spdx_id: "MIT", key: "mit" },
    stargazers_count: 42,
    language: "JavaScript",
    fork: true,
  },
  {
    name: "older-public",
    full_name: "DevSecNinja/older-public",
    description: null,
    homepage: "",
    topics: [],
    default_branch: "main",
    visibility: "public",
    private: false,
    archived: false,
    pushed_at: "2026-01-01T10:00:00Z",
    license: null,
    stargazers_count: 0,
    language: null,
  },
  {
    name: "archived-repo",
    full_name: "DevSecNinja/archived-repo",
    visibility: "public",
    private: false,
    archived: true,
    pushed_at: "2026-05-01T10:00:00Z",
    topics: [],
  },
  {
    name: "secret-repo",
    full_name: "DevSecNinja/secret-repo",
    visibility: "private",
    private: true,
    archived: false,
    pushed_at: "2026-07-01T10:00:00Z",
    topics: [],
  },
];

const profileFixture = {
  login: "DevSecNinja",
  name: "Jean-Paul",
  bio: "Builder",
  avatar_url: "https://avatars.githubusercontent.com/u/1?v=4",
  html_url: "https://github.com/DevSecNinja",
  company: "@Microsoft",
  location: "NL",
  blog: "https://example.com",
  followers: 25,
  public_repos: 47,
};

describe("buildSnapshot", () => {
  const snapshot = buildSnapshot(fixtures, profileFixture, new Date("2026-07-09T12:00:00Z"));

  it("excludes archived and private repositories", () => {
    const names = snapshot.repositories.map((r) => r.name);
    expect(names).toEqual(["older-public", "public-app"]);
  });

  it("sorts by name (A→Z) by default", () => {
    expect(snapshot.repositories[0].name).toBe("older-public");
  });

  it("sets a generatedAt timestamp and profile", () => {
    expect(snapshot.generatedAt).toBe("2026-07-09T12:00:00.000Z");
    expect(snapshot.profile.login).toBe("DevSecNinja");
    expect(snapshot.profile.publicRepos).toBe(47);
    expect(snapshot.profile.archivedCount).toBe(1);
  });

  it("maps stars, language, fork flag, and the unmanaged topic", () => {
    const repo = snapshot.repositories.find((r) => r.name === "public-app");
    expect(repo.stars).toBe(42);
    expect(repo.language).toBe("JavaScript");
    expect(repo.license).toBe("MIT");
    expect(repo.isFork).toBe(true);
    expect(isUnmanaged(repo.topics)).toBe(true);
  });

  it("defaults stars to 0, language to null, and isFork to false when absent", () => {
    const older = snapshot.repositories.find((r) => r.name === "older-public");
    expect(older.stars).toBe(0);
    expect(older.language).toBeNull();
    expect(older.isFork).toBe(false);
    expect(older.homepage).toBeNull();
  });

  it("produces output that validates against the snapshot schema", () => {
    const ajv = new Ajv({ allErrors: true, strict: false, logger: false });
    const validate = ajv.compile(schema);
    const valid = validate(snapshot);
    expect(validate.errors).toBeNull();
    expect(valid).toBe(true);
  });
});

describe("mapProfile", () => {
  it("returns null for missing input", () => {
    expect(mapProfile(null)).toBeNull();
  });
  it("falls back name to login", () => {
    expect(mapProfile({ login: "x" }).name).toBe("x");
  });
});

describe("mapRepository", () => {
  it("defaults topics/stars and nulls language", () => {
    const mapped = mapRepository({ name: "x", full_name: "o/x", pushed_at: "2026-01-01T00:00:00Z" });
    expect(mapped.topics).toEqual([]);
    expect(mapped.stars).toBe(0);
    expect(mapped.language).toBeNull();
  });
});

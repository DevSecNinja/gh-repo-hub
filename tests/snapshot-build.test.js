import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import Ajv from "ajv";
import { buildSnapshot, mapRepository, isUnmanaged } from "../scripts/snapshot-transform.mjs";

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

describe("buildSnapshot", () => {
  const snapshot = buildSnapshot(fixtures, new Date("2026-07-09T12:00:00Z"));

  it("excludes archived and private repositories", () => {
    const names = snapshot.repositories.map((r) => r.name);
    expect(names).toEqual(["public-app", "older-public"]);
    expect(names).not.toContain("archived-repo");
    expect(names).not.toContain("secret-repo");
  });

  it("sorts by most-recently pushed first", () => {
    expect(snapshot.repositories[0].name).toBe("public-app");
  });

  it("sets a generatedAt timestamp", () => {
    expect(snapshot.generatedAt).toBe("2026-07-09T12:00:00.000Z");
  });

  it("maps fields and preserves the unmanaged topic", () => {
    const repo = snapshot.repositories[0];
    expect(repo.fullName).toBe("DevSecNinja/public-app");
    expect(repo.homepage).toBe("https://example.com");
    expect(repo.license).toBe("MIT");
    expect(repo.lastCommitAt).toBe("2026-06-01T09:59:00Z");
    expect(repo.lastPushAt).toBe("2026-06-01T10:00:00Z");
    expect(isUnmanaged(repo.topics)).toBe(true);
  });

  it("normalizes an empty homepage to null", () => {
    const older = snapshot.repositories.find((r) => r.name === "older-public");
    expect(older.homepage).toBeNull();
    expect(older.license).toBeNull();
  });

  it("produces output that validates against the snapshot schema", () => {
    const ajv = new Ajv({ allErrors: true, strict: false, logger: false });
    const validate = ajv.compile(schema);
    const valid = validate(snapshot);
    expect(validate.errors).toBeNull();
    expect(valid).toBe(true);
  });
});

describe("mapRepository", () => {
  it("defaults missing topics to an empty array", () => {
    const mapped = mapRepository({ name: "x", full_name: "o/x", pushed_at: "2026-01-01T00:00:00Z" });
    expect(mapped.topics).toEqual([]);
    expect(mapped.description).toBeNull();
    expect(mapped.lastCommitAt).toBeNull();
  });
});

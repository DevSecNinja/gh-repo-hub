import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  collectInsights,
  createPalette,
  formatInsights,
  parseArgs,
  resolveInsights,
  resolveToken,
  runCli,
  shapeInsights,
} from "../scripts/cli.mjs";

function repository(overrides = {}) {
  return {
    name: "gh-repo-hub",
    fullName: "DevSecNinja/gh-repo-hub",
    visibility: "private",
    archived: false,
    description: "Repository insights",
    homepage: "https://example.test",
    topics: [],
    isUnmanaged: false,
    ...overrides,
  };
}

function client(overrides = {}) {
  return {
    get: vi.fn().mockResolvedValue({ ok: true, status: 200, data: { login: "DevSecNinja" } }),
    listOwnerRepositories: vi.fn().mockResolvedValue({
      repositories: [repository(), repository({
        name: "old-repo",
        fullName: "DevSecNinja/old-repo",
        archived: true,
      })],
      incomplete: false,
    }),
    listOpenPullRequests: vi.fn().mockResolvedValue([{
      number: 24,
      title: "chore(deps): update dependency",
      html_url: "https://github.test/pull/24",
      created_at: "2026-07-01T00:00:00Z",
      user: { login: "renovate[bot]" },
    }]),
    ...overrides,
  };
}

describe("CLI arguments and authentication", () => {
  it("parses commands and output filters", () => {
    expect(parseArgs(["renovate", "--repo", "DevSecNinja/gh-repo-hub", "--json"])).toEqual({
      command: "renovate",
      repo: "DevSecNinja/gh-repo-hub",
      includeArchived: false,
      search: null,
      sort: "name",
      hide: [],
      json: true,
      noCache: false,
      noColor: false,
      help: false,
    });
    expect(parseArgs(["--no-cache"]).noCache).toBe(true);
    expect(parseArgs(["--hide", "unmanaged,archived", "--hide", "private"]).hide).toEqual([
      "unmanaged",
      "archived",
      "private",
    ]);
    expect(parseArgs(["--sort", "activity"]).sort).toBe("activity");
    expect(() => parseArgs(["--sort", "bogus"])).toThrow("--sort must be one of");
    expect(() => parseArgs(["--hide", "bogus"])).toThrow("--hide tag must be one of");
    expect(() => parseArgs(["--unknown"])).toThrow("Unknown option");
    expect(() => parseArgs(["compliance"])).toThrow("Unknown command or argument: compliance");
  });

  it("prefers environment tokens and falls back to the GitHub CLI", async () => {
    const getGhToken = vi.fn().mockResolvedValue("from-gh\n");
    await expect(resolveToken({ env: { GH_TOKEN: "from-env" }, getGhToken })).resolves.toBe("from-env");
    expect(getGhToken).not.toHaveBeenCalled();
    await expect(resolveToken({ env: {}, getGhToken })).resolves.toBe("from-gh");
  });

  it("returns an actionable error when no authentication is available", async () => {
    await expect(resolveToken({
      env: {},
      getGhToken: vi.fn().mockRejectedValue(new Error("gh unavailable")),
    })).rejects.toThrow("gh auth login");
  });
});

describe("CLI insights", () => {
  it("reuses the web engines for project and Renovate insights", async () => {
    const insights = await collectInsights(
      {
        command: "summary",
        repo: null,
        includeArchived: false,
        json: false,
      },
      {
        token: "test-token",
        client: client(),
        now: Date.parse("2026-07-22T00:00:00Z"),
      },
    );

    expect(insights.user).toBe("DevSecNinja");
    expect(insights.repositories.map((repo) => repo.fullName)).toEqual(["DevSecNinja/gh-repo-hub"]);
    expect(insights).not.toHaveProperty("compliance");
    expect(insights.renovate[0]).toMatchObject({
      repository: "DevSecNinja/gh-repo-hub",
      needsAction: true,
    });
  });

  it("explains when an explicitly requested repository is archived", async () => {
    await expect(collectInsights(
      {
        command: "projects",
        repo: "DevSecNinja/old-repo",
        includeArchived: false,
        json: false,
      },
      { token: "test-token", client: client() },
    )).rejects.toThrow("pass --include-archived");
  });

  it("formats text and JSON output", () => {
    const insights = {
      user: "DevSecNinja",
      incomplete: false,
      repositories: [repository()],
      renovate: [],
    };
    const text = formatInsights(insights, { command: "summary", json: false });
    expect(text).toContain("Authenticated as @DevSecNinja");
    expect(text).toContain("Projects (1)");
    expect(text).not.toContain("Compliance");
    expect(text).toContain("Renovate (0 open, 0 need action)");
    expect(JSON.parse(formatInsights(insights, { command: "summary", json: true }))).toEqual(insights);
  });

  it("prints help without requiring authentication", async () => {
    const stdout = { write: vi.fn() };
    const status = await runCli(["--help"], { stdout, stderr: { write: vi.fn() } });
    expect(status).toBe(0);
    expect(stdout.write).toHaveBeenCalledWith(expect.stringContaining("gh auth token"));
  });
});

describe("CLI view shaping and color", () => {
  const insights = {
    user: "DevSecNinja",
    incomplete: false,
    repositories: [
      repository({ name: "gamma", fullName: "DevSecNinja/gamma", visibility: "private" }),
      repository({ name: "alpha", fullName: "DevSecNinja/alpha" }),
      repository({
        name: "beta",
        fullName: "DevSecNinja/beta",
        topics: ["unmanaged"],
        isUnmanaged: true,
      }),
    ],
    renovate: [
      { repository: "DevSecNinja/alpha", number: 1, title: "a", needsAction: false, isAutomerge: true, ageDays: 1 },
      { repository: "DevSecNinja/beta", number: 2, title: "b", needsAction: true, isAutomerge: false, ageDays: 9 },
    ],
  };

  it("hides unmanaged repos across every section and sorts by name", () => {
    const shaped = shapeInsights(insights, { hide: ["unmanaged"], sort: "name" });
    expect(shaped.repositories.map((repo) => repo.fullName)).toEqual([
      "DevSecNinja/alpha",
      "DevSecNinja/gamma",
    ]);
    expect(shaped.renovate.map((pull) => pull.repository)).toEqual(["DevSecNinja/alpha"]);
  });

  it("filters with a free-text search like the website", () => {
    const shaped = shapeInsights(insights, { search: "alpha" });
    expect(shaped.repositories.map((repo) => repo.name)).toEqual(["alpha"]);
  });

  it("emits ANSI color when a palette is enabled and stays plain otherwise", () => {
    const colored = formatInsights(
      shapeInsights(insights, {}),
      { command: "summary", json: false },
      createPalette(true),
    );
    expect(colored).toContain("\u001b[");
    const plain = formatInsights(shapeInsights(insights, {}), { command: "summary", json: false });
    expect(plain).not.toContain("\u001b[");
  });
});

describe("CLI caching", () => {
  async function withCacheDir(run) {
    const directory = await mkdtemp(path.join(tmpdir(), "gh-repo-hub-cache-"));
    try {
      return await run({ env: { GH_REPO_HUB_CACHE_DIR: directory } });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  const options = { command: "projects", repo: null, includeArchived: false, json: false, noCache: false };

  it("writes fresh insights and reuses them on the next run", async () => {
    await withCacheDir(async ({ env }) => {
      const first = client();
      const written = Date.parse("2026-07-22T00:00:00Z");
      const cold = await resolveInsights(options, { token: "t", client: first, env, now: written });
      expect(cold.cachedAt).toBeNull();
      expect(first.listOwnerRepositories).toHaveBeenCalledTimes(1);

      const second = client();
      const warm = await resolveInsights(options, {
        token: "t",
        client: second,
        env,
        now: written + 60_000,
      });
      expect(warm.cachedAt).toBe(written);
      expect(warm.insights.user).toBe("DevSecNinja");
      expect(second.listOwnerRepositories).not.toHaveBeenCalled();
    });
  });

  it("ignores an unexpired summary cached before compliance was removed", async () => {
    await withCacheDir(async ({ env }) => {
      const now = Date.parse("2026-07-22T00:00:00Z");
      const oldKey = JSON.stringify({ command: "summary", repo: null, includeArchived: false });
      const hash = createHash("sha256").update(oldKey).digest("hex").slice(0, 16);
      const legacy = {
        cachedAt: now - 60_000,
        insights: {
          user: "DevSecNinja",
          incomplete: false,
          repositories: [repository({ license: "MIT", defaultBranch: "main" })],
          compliance: [{ repository: "DevSecNinja/gh-repo-hub" }],
          renovate: [],
        },
      };
      await writeFile(path.join(env.GH_REPO_HUB_CACHE_DIR, `insights-${hash}.json`), JSON.stringify(legacy));

      const fresh = client();
      const result = await resolveInsights(parseArgs(["summary", "--json"]), {
        token: "t", client: fresh, env, now,
      });
      expect(result.cachedAt).toBeNull();
      expect(fresh.listOwnerRepositories).toHaveBeenCalledTimes(1);
      expect(result.insights).not.toHaveProperty("compliance");
      expect(result.insights.repositories).toEqual([repository()]);
    });
  });

  it("refreshes once the cache is older than an hour", async () => {
    await withCacheDir(async ({ env }) => {
      const written = Date.parse("2026-07-22T00:00:00Z");
      await resolveInsights(options, { token: "t", client: client(), env, now: written });

      const refreshed = client();
      const result = await resolveInsights(options, {
        token: "t",
        client: refreshed,
        env,
        now: written + 60 * 60 * 1000 + 1,
      });
      expect(result.cachedAt).toBeNull();
      expect(refreshed.listOwnerRepositories).toHaveBeenCalledTimes(1);
    });
  });

  it("bypasses the cache entirely with --no-cache", async () => {
    await withCacheDir(async ({ env }) => {
      const written = Date.parse("2026-07-22T00:00:00Z");
      await resolveInsights(options, { token: "t", client: client(), env, now: written });

      const fresh = client();
      const result = await resolveInsights(
        { ...options, noCache: true },
        { token: "t", client: fresh, env, now: written + 60_000 },
      );
      expect(result.cachedAt).toBeNull();
      expect(fresh.listOwnerRepositories).toHaveBeenCalledTimes(1);
    });
  });

  it("notes the cache timestamp in the printed output", async () => {
    await withCacheDir(async ({ env }) => {
      const written = Date.parse("2026-07-22T00:00:00Z");
      await resolveInsights(options, { token: "t", client: client(), env, now: written });

      const stdout = { write: vi.fn() };
      const status = await runCli(["projects"], {
        token: "t",
        client: client(),
        env,
        now: written + 60_000,
        stdout,
        stderr: { write: vi.fn() },
      });
      expect(status).toBe(0);
      const printed = stdout.write.mock.calls.map((call) => call[0]).join("");
      expect(printed).toContain("Showing cached results from 2026-07-22T00:00:00.000Z");
    });
  });
});

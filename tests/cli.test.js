import { describe, expect, it, vi } from "vitest";
import {
  collectInsights,
  formatInsights,
  parseArgs,
  resolveToken,
  runCli,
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
    defaultBranch: "main",
    license: "MIT",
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
    getRepoTree: vi.fn().mockResolvedValue({
      tree: [
        { path: "renovate.json5" },
        { path: ".github/CODEOWNERS" },
        { path: "README.md" },
        { path: ".github/workflows/config-sync.yml" },
        { path: ".github/workflows/lint.yml" },
        { path: ".github/workflows/test.yml" },
        { path: ".github/workflows/release-please.yml" },
        { path: ".github/workflows/ci-cd.yml" },
        { path: ".devcontainer/devcontainer.json" },
      ],
    }),
    getFileContent: vi.fn().mockImplementation((_owner, _repo, path) => {
      if (path === "renovate.json5") {
        return { content: Buffer.from('{ extends: ["github>DevSecNinja/.github"] }').toString("base64") };
      }
      if (path === ".devcontainer/devcontainer.json") {
        return {
          content: Buffer.from(
            '{ image: "ghcr.io/devsecninja/dotfiles-devcontainer@sha256:abc" }',
          ).toString("base64"),
        };
      }
      return null;
    }),
    getLatestWorkflowRun: vi.fn().mockResolvedValue(new Date().toISOString()),
    listIssues: vi.fn().mockResolvedValue([{ title: "Dependency Dashboard" }]),
    getBranchProtection: vi.fn().mockResolvedValue({ required_status_checks: {} }),
    getDependabotAlerts: vi.fn().mockResolvedValue([]),
    getSecretScanningAlerts: vi.fn().mockResolvedValue([]),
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
    expect(parseArgs(["compliance", "--repo", "DevSecNinja/gh-repo-hub", "--json"])).toEqual({
      command: "compliance",
      repo: "DevSecNinja/gh-repo-hub",
      includeArchived: false,
      json: true,
      help: false,
    });
    expect(() => parseArgs(["--unknown"])).toThrow("Unknown option");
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
  it("reuses the web engines for compliance and Renovate insights", async () => {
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
    expect(insights.compliance[0].status).toBe("Compliant");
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
      compliance: [{ repository: "DevSecNinja/gh-repo-hub", status: "Compliant", results: [] }],
      renovate: [],
    };
    const text = formatInsights(insights, { command: "summary", json: false });
    expect(text).toContain("Authenticated as @DevSecNinja");
    expect(text).toContain("Compliance (1)");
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

import { execFile } from "node:child_process";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(root, "scripts", "cli.mjs");
const fetchMock = path.join(root, "tests", "fixtures", "cli-fetch-mock.mjs");
const { GH_TOKEN: _ghToken, GITHUB_TOKEN: _githubToken, ...cleanEnv } = process.env;
let fakeBin;
let cacheDir;

function run(args, env = {}, { cache = false } = {}) {
  const cliArgs = cache ? args : ["--no-cache", ...args];
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      ["--import", pathToFileURL(fetchMock).href, cli, ...cliArgs],
      {
        cwd: root,
        env: { ...cleanEnv, GH_TOKEN: "e2e-token", GH_REPO_HUB_CACHE_DIR: cacheDir, ...env },
      },
      (error, stdout, stderr) => {
        resolve({ code: error?.code ?? 0, stdout, stderr });
      },
    );
  });
}

beforeAll(async () => {
  fakeBin = await mkdtemp(path.join(tmpdir(), "gh-repo-hub-e2e-"));
  cacheDir = await mkdtemp(path.join(tmpdir(), "gh-repo-hub-e2e-cache-"));
  const gh = path.join(fakeBin, process.platform === "win32" ? "gh.cmd" : "gh");
  await writeFile(
    gh,
    process.platform === "win32" ? "@echo off\r\necho from-gh\r\n" : "#!/bin/sh\nprintf 'from-gh\\n'\n",
  );
  await chmod(gh, 0o755);
});

afterAll(async () => {
  await rm(fakeBin, { recursive: true, force: true });
  await rm(cacheDir, { recursive: true, force: true });
});

describe("CLI end-to-end", () => {
  it("runs the default summary command", async () => {
    const result = await run([]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Authenticated as @DevSecNinja");
    expect(result.stdout).toContain("Projects (1)");
    expect(result.stdout).toContain("Compliance (1)");
    expect(result.stdout).toContain("Renovate (1 open, 1 need action)");
    expect(result.stdout).not.toContain("DevSecNinja/old-repo");
  });

  it.each([
    ["projects", "Projects (1)", "Compliance ("],
    ["compliance", "Compliance (1)", "Renovate ("],
    ["renovate", "Renovate (1 open, 1 need action)", "Projects ("],
  ])("runs the %s command independently", async (command, included, excluded) => {
    const result = await run([command]);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain(included);
    expect(result.stdout).not.toContain(excluded);
  });

  it("filters repositories, includes archived projects, and emits JSON", async () => {
    const result = await run([
      "projects",
      "--repo",
      "DevSecNinja/old-repo",
      "--include-archived",
      "--json",
    ]);

    expect(result.code).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output.repositories).toHaveLength(1);
    expect(output.repositories[0]).toMatchObject({
      fullName: "DevSecNinja/old-repo",
      archived: true,
    });
    expect(output.compliance).toEqual([]);
    expect(output.renovate).toEqual([]);
  });

  // Windows cannot execute the shell-script gh shim through execFile. The
  // injected fallback is covered cross-platform in cli.test.js.
  it.skipIf(process.platform === "win32")("falls back to the authenticated GitHub CLI", async () => {
    const result = await run(["projects"], {
      GH_TOKEN: "",
      GITHUB_TOKEN: "",
      PATH: fakeBin,
    });

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Projects (1)");
  });

  it("prints help without authentication or API access", async () => {
    const result = await run(["--help"], {
      GH_TOKEN: "",
      GITHUB_TOKEN: "",
      PATH: "",
    });

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Usage: gh-repo-hub");
    expect(result.stdout).toContain("gh auth token");
  });

  it.each([
    [["projects", "--repo", "DevSecNinja/old-repo"], "pass --include-archived"],
    [["projects", "--repo", "DevSecNinja/missing"], "not found or not accessible"],
    [["--unknown"], "Unknown option: --unknown"],
  ])("returns a non-zero exit for invalid requests", async (args, message) => {
    const result = await run(args);

    expect(result.code).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toMatch(/^gh-repo-hub: /);
    expect(result.stderr).toContain(message);
  });

  it("applies website-style hide filters to the projects list", async () => {
    const visible = await run(["projects"]);
    expect(visible.stdout).toContain("Projects (1)");
    expect(visible.stdout).toContain("DevSecNinja/gh-repo-hub");

    const hidden = await run(["projects", "--hide", "private"]);
    expect(hidden.code).toBe(0);
    expect(hidden.stdout).toContain("Projects (0)");
    expect(hidden.stdout).not.toContain("DevSecNinja/gh-repo-hub");
  });

  it("stays plain text when stdout is not a TTY", async () => {
    const result = await run(["projects"]);
    expect(result.stdout).not.toContain("\u001b[");
  });

  it("reports rejected credentials", async () => {
    const result = await run(["projects"], { GH_TOKEN: "bad-token" });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("GitHub rejected the token");
  });

  it("caches results and notes the cache on reuse", async () => {
    const isolated = await mkdtemp(path.join(tmpdir(), "gh-repo-hub-e2e-hit-"));
    try {
      const first = await run(["compliance"], { GH_REPO_HUB_CACHE_DIR: isolated }, { cache: true });
      expect(first.code).toBe(0);
      expect(first.stdout).not.toContain("Showing cached results");

      const second = await run(["compliance"], { GH_REPO_HUB_CACHE_DIR: isolated }, { cache: true });
      expect(second.code).toBe(0);
      expect(second.stdout).toContain("Compliance (1)");
      expect(second.stdout).toMatch(/Showing cached results from .+ \(use --no-cache to refresh\)\./);
    } finally {
      await rm(isolated, { recursive: true, force: true });
    }
  });
});

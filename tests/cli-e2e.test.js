import { execFile } from "node:child_process";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(root, "scripts", "cli.mjs");
const fetchMock = path.join(root, "tests", "fixtures", "cli-fetch-mock.mjs");
const { GH_TOKEN: _ghToken, GITHUB_TOKEN: _githubToken, ...cleanEnv } = process.env;
let fakeBin;

function run(args, env = {}) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      ["--import", fetchMock, cli, ...args],
      { cwd: root, env: { ...cleanEnv, GH_TOKEN: "e2e-token", ...env } },
      (error, stdout, stderr) => {
        resolve({ code: error?.code ?? 0, stdout, stderr });
      },
    );
  });
}

beforeAll(async () => {
  fakeBin = await mkdtemp(path.join(tmpdir(), "gh-repo-hub-e2e-"));
  const gh = path.join(fakeBin, "gh");
  await writeFile(gh, "#!/bin/sh\nprintf 'from-gh\\n'\n");
  await chmod(gh, 0o755);
});

afterAll(async () => {
  await rm(fakeBin, { recursive: true, force: true });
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

  it("falls back to the authenticated GitHub CLI", async () => {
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

  it("reports rejected credentials", async () => {
    const result = await run(["projects"], { GH_TOKEN: "bad-token" });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("GitHub rejected the token");
  });
});

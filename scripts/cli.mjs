#!/usr/bin/env node

import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import { createGitHubClient } from "../assets/js/github/client.js";
import { gatherEvidence, pool } from "../assets/js/github/insights.js";
import { evaluateRepository } from "../assets/js/compliance/engine.js";
import { classifyRenovatePR } from "../assets/js/renovate/classify.js";
import { RENOVATE_BOT_LOGIN } from "../assets/js/config.js";

const COMMANDS = new Set(["summary", "projects", "compliance", "renovate"]);

const HELP = `Usage: gh-repo-hub [command] [options]

Read-only GitHub repository insights for the authenticated user.

Commands:
  summary       Show projects, compliance, and Renovate insights (default)
  projects      List repositories
  compliance    Evaluate repository configuration compliance
  renovate      List open Renovate pull requests

Options:
  --repo OWNER/REPO    Limit insights to one repository
  --include-archived   Include archived repositories
  --json               Emit machine-readable JSON
  -h, --help           Show this help

Authentication:
  Uses GH_TOKEN, then GITHUB_TOKEN, then \`gh auth token\`.`;

export function parseArgs(argv) {
  const options = {
    command: "summary",
    repo: null,
    includeArchived: false,
    json: false,
    help: false,
  };
  let commandSeen = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--include-archived") {
      options.includeArchived = true;
    } else if (arg === "--repo") {
      const value = argv[++index];
      if (!value || value.startsWith("-")) throw new Error("--repo requires OWNER/REPO");
      options.repo = value;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!commandSeen && COMMANDS.has(arg)) {
      options.command = arg;
      commandSeen = true;
    } else {
      throw new Error(`Unknown command or argument: ${arg}`);
    }
  }

  return options;
}

function readGhToken() {
  return new Promise((resolve, reject) => {
    execFile(
      "gh",
      ["auth", "token"],
      { encoding: "utf8", windowsHide: true, timeout: 10_000 },
      (error, stdout) => {
        if (error) reject(error);
        else resolve(stdout);
      },
    );
  });
}

export async function resolveToken({ env = process.env, getGhToken = readGhToken } = {}) {
  const environmentToken = env.GH_TOKEN?.trim() || env.GITHUB_TOKEN?.trim();
  if (environmentToken) return environmentToken;

  try {
    const token = String(await getGhToken()).trim();
    if (token) return token;
  } catch {
    // The actionable error below covers both a missing gh binary and no gh session.
  }
  throw new Error("No GitHub token found. Run `gh auth login` or set GH_TOKEN.");
}

function selectRepositories(repositories, options) {
  if (options.repo) {
    const requested = options.repo.toLowerCase();
    const selected = repositories.filter((repo) => repo.fullName.toLowerCase() === requested);
    if (selected.length === 0) {
      throw new Error(`Repository not found or not accessible: ${options.repo}`);
    }
    if (selected[0].archived && !options.includeArchived) {
      throw new Error(`Repository is archived; pass --include-archived: ${options.repo}`);
    }
    return selected;
  }
  return options.includeArchived
    ? repositories
    : repositories.filter((repo) => !repo.archived);
}

async function collectCompliance(client, repositories) {
  return pool(repositories, 4, async (repo) => {
    try {
      const evidence = repo.isUnmanaged ? {} : await gatherEvidence(client, repo);
      return { repository: repo.fullName, ...evaluateRepository(repo, evidence, { authenticated: true }) };
    } catch (error) {
      return {
        repository: repo.fullName,
        status: "Unknown",
        results: [],
        error: error instanceof Error ? error.message : "Unable to evaluate repository",
      };
    }
  });
}

async function collectRenovate(client, repositories, now) {
  const groups = await pool(repositories, 4, async (repo) => {
    const [owner, name] = repo.fullName.split("/");
    const pulls = await client.listOpenPullRequests(owner, name);
    return (pulls || [])
      .filter((pull) => pull.user?.login === RENOVATE_BOT_LOGIN)
      .map((pull) => ({
        repository: repo.fullName,
        number: pull.number,
        title: pull.title,
        url: pull.html_url,
        createdAt: pull.created_at,
        ...classifyRenovatePR({ title: pull.title, createdAt: pull.created_at }, now),
      }));
  });
  return groups.flat().sort((left, right) => right.hoursOpen - left.hoursOpen);
}

export async function collectInsights(options, dependencies = {}) {
  const token = dependencies.token || await resolveToken(dependencies);
  const client = dependencies.client || createGitHubClient({
    token,
    fetchImpl: dependencies.fetchImpl,
  });
  const identity = await client.get("/user");
  if (!identity.ok || !identity.data?.login) {
    throw new Error(
      identity.status === 401
        ? "GitHub rejected the token. Run `gh auth login` and try again."
        : "Could not authenticate with GitHub.",
    );
  }

  const listed = await client.listOwnerRepositories();
  const repositories = selectRepositories(listed.repositories, options);
  const needsCompliance = options.command === "summary" || options.command === "compliance";
  const needsRenovate = options.command === "summary" || options.command === "renovate";
  const [compliance, renovate] = await Promise.all([
    needsCompliance ? collectCompliance(client, repositories) : [],
    needsRenovate ? collectRenovate(client, repositories, dependencies.now ?? Date.now()) : [],
  ]);

  return {
    user: identity.data.login,
    incomplete: listed.incomplete,
    repositories,
    compliance,
    renovate,
  };
}

function projectLines(repositories) {
  const lines = [`Projects (${repositories.length})`];
  for (const repo of repositories) {
    const flags = [repo.visibility, repo.archived ? "archived" : null, repo.isUnmanaged ? "unmanaged" : null]
      .filter(Boolean)
      .join(", ");
    lines.push(`  ${repo.fullName} [${flags}]${repo.description ? ` — ${repo.description}` : ""}`);
  }
  return lines;
}

function complianceLines(evaluations) {
  const lines = [`Compliance (${evaluations.length})`];
  for (const evaluation of evaluations) {
    lines.push(`  [${evaluation.status}] ${evaluation.repository}`);
    for (const result of evaluation.results.filter((item) => item.status !== "pass")) {
      lines.push(`    ${result.status.toUpperCase()} ${result.checkId}${result.detail ? ` — ${result.detail}` : ""}`);
    }
    if (evaluation.error) lines.push(`    UNKNOWN — ${evaluation.error}`);
  }
  return lines;
}

function renovateLines(pulls) {
  const needsAction = pulls.filter((pull) => pull.needsAction).length;
  const lines = [`Renovate (${pulls.length} open, ${needsAction} need action)`];
  for (const pull of pulls) {
    const flags = [
      pull.needsAction ? "needs action" : null,
      pull.isAutomerge ? "automerge" : "manual",
      `${pull.ageDays}d`,
    ].filter(Boolean);
    lines.push(`  ${pull.repository}#${pull.number} [${flags.join(", ")}] — ${pull.title}`);
  }
  return lines;
}

export function formatInsights(insights, options) {
  if (options.json) return `${JSON.stringify(insights, null, 2)}\n`;

  const lines = [`Authenticated as @${insights.user}`];
  if (insights.incomplete) lines.push("Warning: GitHub returned an incomplete repository list.");
  if (options.command === "summary" || options.command === "projects") {
    lines.push("", ...projectLines(insights.repositories));
  }
  if (options.command === "summary" || options.command === "compliance") {
    lines.push("", ...complianceLines(insights.compliance));
  }
  if (options.command === "summary" || options.command === "renovate") {
    lines.push("", ...renovateLines(insights.renovate));
  }
  return `${lines.join("\n")}\n`;
}

export async function runCli(argv, dependencies = {}) {
  const stdout = dependencies.stdout || process.stdout;
  const stderr = dependencies.stderr || process.stderr;
  try {
    const options = parseArgs(argv);
    if (options.help) {
      stdout.write(`${HELP}\n`);
      return 0;
    }
    const insights = await collectInsights(options, dependencies);
    stdout.write(formatInsights(insights, options));
    return 0;
  } catch (error) {
    stderr.write(`gh-repo-hub: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runCli(process.argv.slice(2));
}

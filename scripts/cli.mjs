#!/usr/bin/env node

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createGitHubClient } from "../assets/js/github/client.js";
import { gatherEvidence, pool } from "../assets/js/github/insights.js";
import { evaluateRepository } from "../assets/js/compliance/engine.js";
import { classifyRenovatePR } from "../assets/js/renovate/classify.js";
import { RENOVATE_BOT_LOGIN } from "../assets/js/config.js";
import {
  filterByHiddenTags,
  filterRepos,
  HIDE_TAG_VALUES,
  sortRepos,
  SORT_KEYS,
} from "../assets/js/filter-sort.js";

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
  --search TEXT        Filter repositories by name, description, topic, language
  --sort KEY           Sort repositories: ${SORT_KEYS.join(", ")} (default: name)
  --hide TAG[,TAG...]  Hide repositories by tag (repeatable). Tags:
                       ${HIDE_TAG_VALUES.join(", ")}
  --json               Emit machine-readable JSON
  --no-cache           Skip the cache and fetch fresh results
  --no-color           Disable colored output
  -h, --help           Show this help

Authentication:
  Uses GH_TOKEN, then GITHUB_TOKEN, then \`gh auth token\`.

Filters:
  --search, --sort, and --hide mirror the website's controls and are applied
  to cached results, so switching them never triggers a refetch. Example:
  hide unmanaged and archived repos, most active first:
    gh-repo-hub --hide unmanaged,archived --sort activity

Caching:
  Results are cached for 1 hour under ~/.cache/gh-repo-hub (override with
  GH_REPO_HUB_CACHE_DIR). Pass --no-cache to bypass reading and writing it.

Color:
  Colored output is used on a TTY; disable with --no-color or NO_COLOR.`;

export function parseArgs(argv) {
  const options = {
    command: "summary",
    repo: null,
    includeArchived: false,
    search: null,
    sort: "name",
    hide: [],
    json: false,
    noCache: false,
    noColor: false,
    help: false,
  };
  let commandSeen = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--no-cache") {
      options.noCache = true;
    } else if (arg === "--no-color") {
      options.noColor = true;
    } else if (arg === "--include-archived") {
      options.includeArchived = true;
    } else if (arg === "--repo") {
      const value = argv[++index];
      if (!value || value.startsWith("-")) throw new Error("--repo requires OWNER/REPO");
      options.repo = value;
    } else if (arg === "--search") {
      const value = argv[++index];
      if (value === undefined || value.startsWith("-")) throw new Error("--search requires TEXT");
      options.search = value;
    } else if (arg === "--sort") {
      const value = argv[++index];
      if (!value || value.startsWith("-")) throw new Error("--sort requires KEY");
      if (!SORT_KEYS.includes(value)) {
        throw new Error(`--sort must be one of: ${SORT_KEYS.join(", ")}`);
      }
      options.sort = value;
    } else if (arg === "--hide") {
      const value = argv[++index];
      if (!value || value.startsWith("-")) throw new Error("--hide requires TAG");
      for (const tag of value.split(",").map((entry) => entry.trim()).filter(Boolean)) {
        if (!HIDE_TAG_VALUES.includes(tag)) {
          throw new Error(`--hide tag must be one of: ${HIDE_TAG_VALUES.join(", ")}`);
        }
        if (!options.hide.includes(tag)) options.hide.push(tag);
      }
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

const CACHE_TTL_MS = 60 * 60 * 1000;

export function cacheDirectory({ env = process.env, homedir = os.homedir } = {}) {
  const override = env.GH_REPO_HUB_CACHE_DIR?.trim();
  return override || path.join(homedir(), ".cache", "gh-repo-hub");
}

function cacheFileName(options) {
  const key = JSON.stringify({
    command: options.command,
    repo: options.repo,
    includeArchived: options.includeArchived,
  });
  const hash = createHash("sha256").update(key).digest("hex").slice(0, 16);
  return `insights-${hash}.json`;
}

export async function readCachedInsights(options, dependencies = {}) {
  const now = dependencies.now ?? Date.now();
  const file = path.join(cacheDirectory(dependencies), cacheFileName(options));
  try {
    const entry = JSON.parse(await readFile(file, "utf8"));
    if (typeof entry.cachedAt !== "number" || now - entry.cachedAt > CACHE_TTL_MS) return null;
    return { insights: entry.insights, cachedAt: entry.cachedAt };
  } catch {
    return null;
  }
}

export async function writeCachedInsights(options, insights, dependencies = {}) {
  const now = dependencies.now ?? Date.now();
  const directory = cacheDirectory(dependencies);
  await mkdir(directory, { recursive: true });
  await writeFile(
    path.join(directory, cacheFileName(options)),
    `${JSON.stringify({ cachedAt: now, insights }, null, 2)}\n`,
  );
}

export async function resolveInsights(options, dependencies = {}) {
  if (options.noCache) {
    return { insights: await collectInsights(options, dependencies), cachedAt: null };
  }

  const cached = await readCachedInsights(options, dependencies);
  if (cached) return cached;

  const insights = await collectInsights(options, dependencies);
  try {
    await writeCachedInsights(options, insights, dependencies);
  } catch {
    // Caching is best-effort; a write failure must not break the command.
  }
  return { insights, cachedAt: null };
}

export function shapeInsights(insights, options) {
  const statusByFullName = {};
  for (const evaluation of insights.compliance) {
    statusByFullName[evaluation.repository] = evaluation.status;
  }

  let repositories = filterRepos(insights.repositories, options.search || "");
  repositories = filterByHiddenTags(repositories, options.hide || [], statusByFullName);
  repositories = sortRepos(repositories, options.sort || "name");

  const visible = new Set(repositories.map((repo) => repo.fullName));
  const complianceByRepo = new Map(
    insights.compliance.map((evaluation) => [evaluation.repository, evaluation]),
  );
  const compliance = repositories
    .map((repo) => complianceByRepo.get(repo.fullName))
    .filter(Boolean);
  const renovate = insights.renovate.filter((pull) => visible.has(pull.repository));

  return { ...insights, repositories, compliance, renovate };
}

export function createPalette(enabled) {
  const style = (codes) => (text) => (enabled ? `\u001b[${codes}m${text}\u001b[0m` : String(text));
  return {
    enabled,
    bold: style("1"),
    dim: style("2"),
    red: style("31"),
    green: style("32"),
    yellow: style("33"),
    cyan: style("36"),
    magenta: style("35"),
    title: style("1;4"),
    user: style("1;36"),
  };
}

function paintVisibility(visibility, palette) {
  if (visibility === "private") return palette.yellow(visibility);
  if (visibility === "public") return palette.green(visibility);
  return visibility;
}

function paintStatus(status, palette) {
  switch (status) {
    case "Compliant":
      return palette.green(status);
    case "Deviating":
      return palette.red(status);
    case "Warning":
      return palette.yellow(status);
    case "Unmanaged":
    case "Unknown":
      return palette.dim(status);
    default:
      return status;
  }
}

function paintResult(status, palette) {
  const label = status.toUpperCase();
  if (status === "fail") return palette.red(label);
  if (status === "warn") return palette.yellow(label);
  if (status === "pass") return palette.green(label);
  return palette.dim(label);
}

function projectLines(repositories, c) {
  const lines = [c.title(`Projects (${repositories.length})`)];
  repositories.forEach((repo, index) => {
    if (index > 0) lines.push("");
    const flags = [
      paintVisibility(repo.visibility, c),
      repo.archived ? c.dim("archived") : null,
      repo.isUnmanaged ? c.magenta("unmanaged") : null,
    ]
      .filter(Boolean)
      .join(", ");
    const description = repo.description ? c.dim(` — ${repo.description}`) : "";
    lines.push(`  ${c.bold(repo.fullName)} [${flags}]${description}`);
  });
  return lines;
}

function complianceLines(evaluations, c) {
  const lines = [c.title(`Compliance (${evaluations.length})`)];
  for (const evaluation of evaluations) {
    lines.push(`  [${paintStatus(evaluation.status, c)}] ${c.bold(evaluation.repository)}`);
    for (const result of evaluation.results.filter((item) => item.status !== "pass")) {
      const detail = result.detail ? c.dim(` — ${result.detail}`) : "";
      lines.push(`    ${paintResult(result.status, c)} ${result.checkId}${detail}`);
    }
    if (evaluation.error) lines.push(`    ${c.dim("UNKNOWN")} — ${evaluation.error}`);
  }
  return lines;
}

function renovateLines(pulls, c) {
  const needsAction = pulls.filter((pull) => pull.needsAction).length;
  const lines = [c.title(`Renovate (${pulls.length} open, ${needsAction} need action)`)];
  for (const pull of pulls) {
    const flags = [
      pull.needsAction ? c.red("needs action") : null,
      pull.isAutomerge ? c.cyan("automerge") : c.dim("manual"),
      c.dim(`${pull.ageDays}d`),
    ].filter(Boolean);
    lines.push(`  ${c.bold(`${pull.repository}#${pull.number}`)} [${flags.join(", ")}] — ${pull.title}`);
  }
  return lines;
}

export function formatInsights(insights, options, palette = createPalette(false)) {
  if (options.json) return `${JSON.stringify(insights, null, 2)}\n`;

  const lines = [`Authenticated as ${palette.user(`@${insights.user}`)}`];
  if (insights.incomplete) {
    lines.push(palette.yellow("Warning: GitHub returned an incomplete repository list."));
  }
  if (options.command === "summary" || options.command === "projects") {
    lines.push("", ...projectLines(insights.repositories, palette));
  }
  if (options.command === "summary" || options.command === "compliance") {
    lines.push("", ...complianceLines(insights.compliance, palette));
  }
  if (options.command === "summary" || options.command === "renovate") {
    lines.push("", ...renovateLines(insights.renovate, palette));
  }
  return `${lines.join("\n")}\n`;
}

function shouldUseColor(options, stream, env) {
  if (options.noColor || options.json) return false;
  if (env.NO_COLOR !== undefined) return false;
  if (env.FORCE_COLOR) return true;
  return Boolean(stream && stream.isTTY);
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
    const { insights, cachedAt } = await resolveInsights(options, dependencies);
    const env = dependencies.env || process.env;
    const palette = createPalette(shouldUseColor(options, stdout, env));
    stdout.write(formatInsights(shapeInsights(insights, options), options, palette));
    if (cachedAt !== null) {
      const timestamp = new Date(cachedAt).toISOString();
      const notice = `Showing cached results from ${timestamp} (use --no-cache to refresh).\n`;
      if (options.json) stderr.write(notice);
      else stdout.write(palette.dim(notice));
    }
    return 0;
  } catch (error) {
    stderr.write(`gh-repo-hub: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runCli(process.argv.slice(2));
}

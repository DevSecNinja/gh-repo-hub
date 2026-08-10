import { escapeHtml } from "./repo-card.js";

const FAILURE_CONCLUSIONS = new Set([
  "action_required",
  "cancelled",
  "failure",
  "stale",
  "startup_failure",
  "timed_out",
]);

const TRIGGER_LABELS = {
  branch_protection_rule: "Branch protection",
  check_run: "Check run",
  create: "Branch/tag created",
  delete: "Branch/tag deleted",
  deployment: "Deployment",
  discussion: "Discussion",
  issues: "Issues",
  merge_group: "Merge queue",
  pull_request: "Pull request",
  pull_request_target: "Pull request target",
  push: "Push",
  release: "Release",
  repository_dispatch: "Repository dispatch",
  schedule: "Schedule",
  workflow_call: "Reusable workflow",
  workflow_dispatch: "Manual",
  workflow_run: "Workflow run",
};

function unquote(value) {
  const text = String(value || "").trim();
  if (
    text.length >= 2 &&
    ((text.startsWith('"') && text.endsWith('"')) ||
      (text.startsWith("'") && text.endsWith("'")))
  ) {
    return text.slice(1, -1);
  }
  return text;
}

/**
 * Extract top-level workflow triggers and cron schedules without interpreting
 * arbitrary YAML. GitHub workflow event keys are direct children of `on`.
 */
export function parseWorkflowTriggers(text) {
  if (typeof text !== "string" || text.trim() === "") return { triggers: [], schedules: [] };
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const onIndex = lines.findIndex((line) => /^(?:"on"|'on'|on)\s*:/.test(line));
  if (onIndex < 0) return { triggers: [], schedules: [] };

  const onLine = lines[onIndex];
  const inline = onLine.replace(/^(?:"on"|'on'|on)\s*:\s*/, "").trim();
  if (inline) {
    const values = inline.startsWith("[") && inline.endsWith("]")
      ? inline.slice(1, -1).split(",")
      : [inline];
    return {
      triggers: values.map(unquote).filter(Boolean),
      schedules: [],
    };
  }

  const block = [];
  for (let i = onIndex + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === "" || line.trimStart().startsWith("#")) {
      block.push(line);
      continue;
    }
    if (!/^\s/.test(line)) break;
    block.push(line);
  }

  const eventIndent = block
    .filter((line) => line.trim() && !line.trimStart().startsWith("#"))
    .map((line) => line.match(/^\s*/)[0].length)
    .find((indent) => indent > 0);
  if (!eventIndent) return { triggers: [], schedules: [] };

  const triggers = [];
  const schedules = [];
  for (const line of block) {
    const indent = line.match(/^\s*/)[0].length;
    const event = line.trim().match(/^([A-Za-z_][\w-]*)\s*:/);
    if (indent === eventIndent && event) triggers.push(event[1]);
    const cron = line.trim().match(/^(?:-\s*)?cron\s*:\s*(.+?)\s*(?:#.*)?$/);
    if (indent > eventIndent && cron) schedules.push(unquote(cron[1]));
  }
  return { triggers: [...new Set(triggers)], schedules: [...new Set(schedules)] };
}

export function isFailedWorkflow(workflow) {
  return FAILURE_CONCLUSIONS.has(workflow?.latestRun?.conclusion);
}

export function filterWorkflows(workflows, filter = "all") {
  const all = workflows || [];
  if (filter === "enabled") return all.filter((workflow) => workflow.state === "active");
  if (filter === "disabled") return all.filter((workflow) => workflow.state !== "active");
  if (filter === "scheduled") return all.filter((workflow) => workflow.schedules?.length > 0);
  if (filter === "failed") return all.filter(isFailedWorkflow);
  return [...all];
}

function relativeTime(value, now = Date.now()) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

function humanize(value) {
  return String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function renderWorkflow(workflow, now) {
  const enabled = workflow.state === "active";
  const stateLabel = enabled ? "Enabled" : humanize(workflow.state || "disabled");
  const triggerTags = (workflow.triggers || [])
    .map((trigger) => `<span class="workflow-tag">${escapeHtml(TRIGGER_LABELS[trigger] || humanize(trigger))}</span>`)
    .join("");
  const schedules = (workflow.schedules || [])
    .map((cron) => `<code class="workflow-cron" title="Scheduled in UTC">${escapeHtml(cron)} UTC</code>`)
    .join("");
  const latestAt = workflow.latestRun?.runStartedAt || workflow.latestRun?.createdAt;
  const latestRelative = relativeTime(latestAt, now);
  const latest = latestRelative
    ? `<a class="workflow-last-run" href="${escapeHtml(workflow.latestRun.url)}" rel="noopener noreferrer">
        Last ${escapeHtml(workflow.latestRun.event || "run")} <time datetime="${escapeHtml(latestAt)}" title="${escapeHtml(new Date(latestAt).toLocaleString())}">${escapeHtml(latestRelative)}</time>
      </a>`
    : '<span class="workflow-last-run">Never run</span>';
  const conclusion = workflow.latestRun?.conclusion || workflow.latestRun?.status;
  const runStatus = conclusion
    ? `<span class="workflow-run-status workflow-run-status--${isFailedWorkflow(workflow) ? "failed" : "ok"}">${escapeHtml(humanize(conclusion))}</span>`
    : "";

  return `<li class="workflow-card${enabled ? "" : " workflow-card--disabled"}">
    <div class="workflow-card__head">
      <div>
        <a class="workflow-card__name" href="${escapeHtml(workflow.url)}" rel="noopener noreferrer">${escapeHtml(workflow.name)}</a>
        <span class="workflow-card__path">${escapeHtml(workflow.path)}</span>
      </div>
      <span class="workflow-state workflow-state--${enabled ? "enabled" : "disabled"}">${escapeHtml(stateLabel)}</span>
    </div>
    <div class="workflow-card__details">${triggerTags || '<span class="workflow-tag">Trigger unavailable</span>'}${schedules}</div>
    <div class="workflow-card__run">${latest}${runStatus}</div>
  </li>`;
}

/**
 * Render all Actions workflows grouped by repository.
 * @param {object[]} workflows
 * @param {{ filter?: string, authenticated?: boolean, loading?: boolean, now?: number }} options
 */
export function renderWorkflows(workflows, options = {}) {
  const { filter = "all", authenticated = true, loading = false, now = Date.now() } = options;
  if (!authenticated) {
    return '<div class="state state--empty"><p>Sign in to inspect GitHub Actions workflows.</p></div>';
  }
  if (loading) {
    return '<div class="state state--loading"><p>Loading workflows and recent runs…</p></div>';
  }

  const all = workflows || [];
  const enabledCount = all.filter((workflow) => workflow.state === "active").length;
  const disabledCount = all.length - enabledCount;
  const scheduledCount = all.filter((workflow) => workflow.schedules?.length > 0).length;
  const failedCount = all.filter(isFailedWorkflow).length;
  const filterButton = (value, label, count) =>
    `<button type="button" class="workflow-filter" data-workflow-filter="${value}" aria-pressed="${filter === value ? "true" : "false"}">${escapeHtml(label)} (${count})</button>`;
  const filters = `<div class="workflow-filters" role="group" aria-label="Filter workflows">
    ${filterButton("all", "All", all.length)}
    ${filterButton("enabled", "Enabled", enabledCount)}
    ${filterButton("disabled", "Disabled", disabledCount)}
    ${filterButton("scheduled", "Scheduled", scheduledCount)}
    ${filterButton("failed", "Latest failed", failedCount)}
  </div>`;

  if (all.length === 0) {
    return `${filters}<div class="state state--empty"><p>No GitHub Actions workflows found.</p></div>`;
  }

  const filtered = filterWorkflows(all, filter);
  if (filtered.length === 0) {
    return `${filters}<div class="state state--empty"><p>No workflows match this filter.</p></div>`;
  }

  const byRepo = new Map();
  for (const workflow of filtered) {
    if (!byRepo.has(workflow.repoFullName)) byRepo.set(workflow.repoFullName, []);
    byRepo.get(workflow.repoFullName).push(workflow);
  }
  const groups = [...byRepo.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .map(([repoFullName, items]) => `<section class="workflow-repo">
      <h3 class="workflow-repo__title">
        <a href="https://github.com/${escapeHtml(repoFullName)}/actions" rel="noopener noreferrer">${escapeHtml(repoFullName)}</a>
        <span>${items.length} workflow${items.length === 1 ? "" : "s"}</span>
      </h3>
      <ul class="workflow-list">${items
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
        .map((workflow) => renderWorkflow(workflow, now))
        .join("")}</ul>
    </section>`)
    .join("");

  return `${filters}
    <p class="workflows__summary" role="status">${all.length} workflow${all.length === 1 ? "" : "s"} across ${new Set(all.map((workflow) => workflow.repoFullName)).size} repositories</p>
    <div class="workflow-repos">${groups}</div>`;
}

const FILTERS = [
  ["all", "All"],
  ["enabled", "Enabled"],
  ["disabled", "Disabled"],
  ["scheduled", "Scheduled"],
  ["latest-failed", "Latest failed"],
];

function compareText(left, right) {
  return String(left ?? "").localeCompare(String(right ?? ""), undefined, {
    sensitivity: "base",
  });
}

function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttr(value) {
  return escapeText(value)
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeGitHubUrl(value) {
  try {
    const url = new URL(String(value));
    if (url.protocol !== "https:" || url.hostname !== "github.com") return null;
    return String(value);
  } catch {
    return null;
  }
}

function repoActionsUrl(repoFullName) {
  const [owner = "", repo = ""] = String(repoFullName).split("/");
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions`;
}

function repoHeadingId(repoFullName) {
  const encoded = Array.from(String(repoFullName), (character) =>
    character.codePointAt(0).toString(16),
  ).join("-");
  return `workflow-group-${encoded || "unknown"}`;
}

function sortedGroups(groups) {
  return (Array.isArray(groups) ? groups : [])
    .map((group) => ({
      ...group,
      workflows: [...(Array.isArray(group?.workflows) ? group.workflows : [])].sort(
        (left, right) =>
          compareText(left.name, right.name) || compareText(left.path, right.path),
      ),
    }))
    .sort((left, right) => compareText(left.repoFullName, right.repoFullName));
}

/**
 * Group a flat workflow collection into deterministic repository groups.
 */
export function groupWorkflowsByRepo(workflows) {
  const byRepo = new Map();
  for (const workflow of Array.isArray(workflows) ? workflows : []) {
    if (!workflow?.repoFullName) continue;
    if (!byRepo.has(workflow.repoFullName)) {
      byRepo.set(workflow.repoFullName, {
        repoFullName: workflow.repoFullName,
        visibility: workflow.visibility === "private" ? "private" : "public",
        actionsUrl: workflow.actionsUrl || repoActionsUrl(workflow.repoFullName),
        workflows: [],
      });
    }
    byRepo.get(workflow.repoFullName).workflows.push(workflow);
  }
  return sortedGroups([...byRepo.values()]);
}

export function countWorkflowInventory(groups) {
  const normalized = sortedGroups(groups);
  return {
    workflowCount: normalized.reduce((total, group) => total + group.workflows.length, 0),
    repoCount: normalized.filter((group) => group.workflows.length > 0).length,
  };
}

export function countWorkflowCategories(groups) {
  const workflows = sortedGroups(groups).flatMap((group) => group.workflows);
  return {
    all: workflows.length,
    enabled: workflows.filter((workflow) => workflow.isEnabled === true).length,
    disabled: workflows.filter((workflow) => workflow.isEnabled !== true).length,
    scheduled: workflows.filter((workflow) => workflow.isScheduled === true).length,
    "latest-failed": workflows.filter(
      (workflow) =>
        workflow.latestRun?.available === true &&
        workflow.latestRun.run?.isLatestFailed === true,
    ).length,
  };
}

export function applyWorkflowFilter(groups, filter = "all") {
  const predicate =
    filter === "all"
      ? () => true
      : filter === "enabled"
        ? (workflow) => workflow.isEnabled === true
        : filter === "disabled"
          ? (workflow) => workflow.isEnabled !== true
          : filter === "scheduled"
            ? (workflow) => workflow.isScheduled === true
            : filter === "latest-failed"
              ? (workflow) =>
                  workflow.latestRun?.available === true &&
                  workflow.latestRun.run?.isLatestFailed === true
              : () => false;

  return sortedGroups(groups)
    .map((group) => ({
      ...group,
      workflows: group.workflows.filter(predicate),
    }))
    .filter((group) => group.workflows.length > 0);
}

export function renderWorkflowFilters(groups, filter = "all") {
  const counts = countWorkflowCategories(groups);
  return `<div class="workflow-filters" role="group" aria-label="Filter workflows">
    ${FILTERS.map(
      ([value, label]) =>
        `<button type="button" class="workflow-filter" data-workflow-filter="${value}" aria-pressed="${
          filter === value ? "true" : "false"
        }">${label} <span>${counts[value]}</span></button>`,
    ).join("")}
  </div>`;
}

function relativeTime(value, now = Date.now()) {
  const timestamp = new Date(value).getTime();
  const reference = new Date(now).getTime();
  if (!Number.isFinite(timestamp) || !Number.isFinite(reference)) return "time unavailable";
  const seconds = Math.round((timestamp - reference) / 1000);
  const absolute = Math.abs(seconds);
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (absolute < 60) return formatter.format(seconds, "second");
  if (absolute < 3600) return formatter.format(Math.round(seconds / 60), "minute");
  if (absolute < 86400) return formatter.format(Math.round(seconds / 3600), "hour");
  return formatter.format(Math.round(seconds / 86400), "day");
}

function renderExternalLink(url, className, content, label) {
  const safe = safeGitHubUrl(url);
  if (!safe) return `<span class="${className}">${content}</span>`;
  return `<a class="${className}" href="${escapeAttr(safe)}" target="_blank" rel="noopener noreferrer"${
    label ? ` aria-label="${escapeAttr(label)}"` : ""
  }>${content}</a>`;
}

function renderTriggerDetails(workflow) {
  if (!workflow.fileAvailable) {
    return '<p class="workflow-row__unavailable">Workflow file could not be read.</p>';
  }
  if (!workflow.triggersReadable) {
    return '<p class="workflow-row__unavailable">Trigger details unavailable.</p>';
  }
  const triggers =
    workflow.triggers?.length > 0
      ? workflow.triggers
          .map((trigger) => `<span class="workflow-tag">${escapeText(trigger)}</span>`)
          .join("")
      : '<span class="workflow-row__muted">No known triggers</span>';
  const schedules = (workflow.schedules || [])
    .map(
      (schedule) =>
        `<li><code>${escapeText(schedule)}</code> <span class="workflow-row__muted">(UTC)</span></li>`,
    )
    .join("");
  return `<div class="workflow-row__triggers"><span class="workflow-row__label">Triggers</span>${triggers}</div>${
    schedules
      ? `<div class="workflow-row__schedules"><span class="workflow-row__label">Schedules</span><ul>${schedules}</ul></div>`
      : ""
  }`;
}

function renderRunDetails(workflow, now) {
  const latest = workflow.latestRun;
  if (!latest || latest.available !== true) {
    return '<p class="workflow-row__unavailable">Run details unavailable.</p>';
  }
  if (!latest.run) {
    return '<p class="workflow-row__run workflow-row__muted">Never run.</p>';
  }

  const run = latest.run;
  const outcome = run.status === "completed" ? run.conclusion || "completed" : run.status;
  const iso = new Date(run.startedAt).toISOString();
  const time = `<time datetime="${escapeAttr(iso)}" title="${escapeAttr(iso)}">${escapeText(
    relativeTime(run.startedAt, now),
  )}</time>`;
  const content = `<span>${escapeText(run.event || "unknown event")}</span><span aria-hidden="true">·</span><span>${escapeText(
    String(outcome || "unknown").replaceAll("_", " "),
  )}</span><span aria-hidden="true">·</span>${time}`;
  return `<p class="workflow-row__run${
    run.isLatestFailed ? " workflow-row__run--failed" : ""
  }"><span class="workflow-row__label">Latest run</span>${renderExternalLink(
    run.url,
    "workflow-row__run-link",
    content,
    `Open latest run for ${workflow.name}`,
  )}</p>`;
}

export function renderWorkflowRow(workflow, { now = Date.now() } = {}) {
  const name = escapeText(workflow.name || "Unnamed workflow");
  const link = renderExternalLink(
    workflow.url,
    "workflow-row__link",
    name,
    `Open ${workflow.name || "workflow"} on GitHub`,
  );
  const stateLabel = workflow.isEnabled ? "Enabled" : "Disabled";
  return `<li class="workflow-row">
    <div class="workflow-row__header">
      <h4 class="workflow-row__name">${link}</h4>
      <span class="workflow-status workflow-status--${
        workflow.isEnabled ? "enabled" : "disabled"
      }" title="GitHub state: ${escapeAttr(workflow.state || "unknown")}">${stateLabel}</span>
    </div>
    <code class="workflow-row__path">${escapeText(workflow.path)}</code>
    <div class="workflow-row__details">
      ${renderTriggerDetails(workflow)}
      ${renderRunDetails(workflow, now)}
    </div>
  </li>`;
}

export function renderWorkflowGroup(group, { now = Date.now() } = {}) {
  const headingId = repoHeadingId(group.repoFullName);
  const repoName = escapeText(group.repoFullName);
  const link = renderExternalLink(
    group.actionsUrl || repoActionsUrl(group.repoFullName),
    "workflow-group__link",
    repoName,
    `Open Actions for ${group.repoFullName}`,
  );
  const visibility =
    group.visibility === "private"
      ? '<span class="workflow-group__visibility">Private</span>'
      : "";
  return `<section class="workflow-group" aria-labelledby="${headingId}">
    <div class="workflow-group__header">
      <h3 id="${headingId}" class="workflow-group__title">${link}</h3>
      ${visibility}
      <span class="workflow-group__count">${group.workflows.length} ${
        group.workflows.length === 1 ? "workflow" : "workflows"
      }</span>
    </div>
    <ul class="workflow-list">${group.workflows
      .map((workflow) => renderWorkflowRow(workflow, { now }))
      .join("")}</ul>
  </section>`;
}

function renderPartialNotice() {
  return `<div class="workflow-state workflow-state--partial" role="status">
    <strong>Results may be incomplete.</strong>
    <span>Some repositories or workflow details could not be read.</span>
  </div>`;
}

/**
 * Render inventory content and all loading/empty/recovery states. Filters are
 * rendered separately so they remain usable during no-match and partial states.
 */
export function renderWorkflowsCenter(
  groups,
  {
    filter = "all",
    loading = false,
    incomplete = false,
    unavailable = false,
    refreshedAt = null,
    now = Date.now(),
  } = {},
) {
  if (loading) {
    return `<div class="workflow-state workflow-state--loading" role="status">
      <span class="workflow-state__pulse" aria-hidden="true"></span>
      <p>Loading workflow inventory…</p>
    </div>`;
  }

  if (unavailable) {
    return `<div class="workflow-state workflow-state--error" role="alert">
      <strong>Workflow data is unavailable.</strong>
      <p>Check that your token includes Actions: Read-only, then try again.</p>
      <button type="button" class="workflow-retry" data-workflows-retry>Try again</button>
    </div>`;
  }

  const normalized = sortedGroups(groups);
  const filtered = applyWorkflowFilter(normalized, filter);
  const totals = countWorkflowInventory(normalized);
  const visibleTotals = countWorkflowInventory(filtered);
  const freshness = refreshedAt
    ? `<p class="workflow-freshness" role="status">Workflows updated <time datetime="${escapeAttr(
        new Date(refreshedAt).toISOString(),
      )}">${escapeText(relativeTime(refreshedAt, now))}</time>.</p>`
    : "";
  const summary = `<p class="workflow-summary">${totals.workflowCount} ${
    totals.workflowCount === 1 ? "workflow" : "workflows"
  } across ${totals.repoCount} ${totals.repoCount === 1 ? "repository" : "repositories"}</p>`;
  const partial = incomplete ? renderPartialNotice() : "";

  if (totals.workflowCount === 0) {
    return `${freshness}${summary}${partial}<div class="workflow-state workflow-state--empty">
      <p>No workflows found${incomplete ? " in the available results" : ""}.</p>
    </div>`;
  }

  if (visibleTotals.workflowCount === 0) {
    return `${freshness}${summary}${partial}<div class="workflow-state workflow-state--empty">
      <p>No workflows match this filter.</p>
    </div>`;
  }

  return `${freshness}${summary}${partial}<div class="workflow-groups">${filtered
    .map((group) => renderWorkflowGroup(group, { now }))
    .join("")}</div>`;
}

import { decodeContent } from "../compliance/evidence.js";
import { pool } from "./insights.js";
import { classifyWorkflow } from "../workflows/classify.js";
import { parseWorkflowTriggers } from "../workflows/parse-triggers.js";

function compareText(left, right) {
  return String(left ?? "").localeCompare(String(right ?? ""), undefined, {
    sensitivity: "base",
  });
}

function actionsUrl(fullName) {
  const [owner = "", repo = ""] = String(fullName).split("/");
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions`;
}

async function workflowDetails(client, repo, rawWorkflow) {
  const [owner, name] = String(repo.fullName).split("/");
  const [fileResult, runResult] = await Promise.all([
    Promise.resolve(client.getFileContent(owner, name, rawWorkflow.path)).catch(() => null),
    Promise.resolve(client.getWorkflowRunSummary(owner, name, rawWorkflow.id)).catch(() => ({
      available: false,
      run: null,
    })),
  ]);

  const fileAvailable = fileResult !== null;
  const parsed = fileAvailable
    ? parseWorkflowTriggers(decodeContent(fileResult))
    : { triggers: [], schedules: [], readable: false };
  const base = {
    id: rawWorkflow.id,
    repoFullName: repo.fullName,
    name: rawWorkflow.name || rawWorkflow.path || "Unnamed workflow",
    path: rawWorkflow.path || "",
    url: rawWorkflow.html_url || actionsUrl(repo.fullName),
    state: rawWorkflow.state || "unknown",
    fileAvailable,
    triggers: parsed.triggers,
    schedules: parsed.schedules,
    triggersReadable: parsed.readable,
    latestRun:
      runResult && typeof runResult.available === "boolean"
        ? runResult
        : { available: false, run: null },
  };

  return {
    ...base,
    ...classifyWorkflow(base),
  };
}

/**
 * Gather the authenticated, in-memory workflow inventory with bounded
 * concurrency and per-repository/detail failure isolation.
 */
export async function gatherWorkflowInventory(client, repos) {
  const sourceRepos = Array.isArray(repos) ? repos.filter((repo) => repo?.fullName) : [];
  if (sourceRepos.length === 0) {
    return { groups: [], incomplete: false, unavailable: false };
  }

  const repoResults = await pool(sourceRepos, 4, async (repo) => {
    const [owner, name] = String(repo.fullName).split("/");
    let inventory;
    try {
      inventory = await client.listWorkflowInventory(owner, name);
    } catch {
      inventory = { workflows: [], incomplete: true, unavailable: true };
    }

    if (!inventory || inventory.unavailable) {
      return { unavailable: true, incomplete: true, group: null };
    }

    const rawWorkflows = Array.isArray(inventory.workflows) ? inventory.workflows : [];
    const workflows = await pool(rawWorkflows, 4, (workflow) =>
      workflowDetails(client, repo, workflow),
    );
    workflows.sort(
      (left, right) => compareText(left.name, right.name) || compareText(left.path, right.path),
    );

    const detailIncomplete = workflows.some(
      (workflow) => !workflow.fileAvailable || workflow.latestRun.available === false,
    );
    return {
      unavailable: false,
      incomplete: Boolean(inventory.incomplete || detailIncomplete),
      group:
        workflows.length === 0
          ? null
          : {
              repoFullName: repo.fullName,
              visibility: repo.visibility === "private" ? "private" : "public",
              actionsUrl: actionsUrl(repo.fullName),
              workflows,
            },
    };
  });

  const failedRepositories = repoResults.filter((result) => result.unavailable).length;
  const unavailable = failedRepositories === sourceRepos.length;
  if (unavailable) {
    return { groups: [], incomplete: true, unavailable: true };
  }

  const groups = repoResults
    .map((result) => result.group)
    .filter(Boolean)
    .sort((left, right) => compareText(left.repoFullName, right.repoFullName));
  return {
    groups,
    incomplete: repoResults.some((result) => result.incomplete),
    unavailable: false,
  };
}

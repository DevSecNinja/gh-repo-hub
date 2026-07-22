import { buildEvidence, decodeContent } from "../compliance/evidence.js";

const RENOVATE_CONFIG_PATHS = [
  "renovate.json5",
  "renovate.json",
  ".github/renovate.json5",
  ".github/renovate.json",
  ".renovaterc.json",
];

async function firstFileText(client, owner, repo, paths) {
  for (const path of paths) {
    const content = await client.getFileContent(owner, repo, path);
    if (content) {
      const text = decodeContent(content);
      if (text) return text;
    }
  }
  return null;
}

/** Gather the compliance evidence for one repository via read-only reads. */
export async function gatherEvidence(client, repo) {
  const [owner, name] = repo.fullName.split("/");
  const [tree, renovateConfigText, devcontainerText, configSyncLatestRunAt, issues] =
    await Promise.all([
      client.getRepoTree(owner, name, repo.defaultBranch || "HEAD"),
      firstFileText(client, owner, name, RENOVATE_CONFIG_PATHS),
      firstFileText(client, owner, name, [".devcontainer/devcontainer.json", ".devcontainer.json"]),
      client.getLatestWorkflowRun(owner, name, "config-sync.yml"),
      client.listIssues(owner, name),
    ]);

  const hasDependencyDashboard = (issues || []).some(
    (issue) => typeof issue.title === "string" && /dependency dashboard/i.test(issue.title),
  );

  const [protection, dependabot, secretScanning] = await Promise.all([
    client.getBranchProtection(owner, name, repo.defaultBranch || "main"),
    client.getDependabotAlerts(owner, name),
    client.getSecretScanningAlerts(owner, name),
  ]);

  let openSecurityAlertCount;
  if (dependabot === null && secretScanning === null) {
    openSecurityAlertCount = undefined;
  } else {
    openSecurityAlertCount = (dependabot?.length || 0) + (secretScanning?.length || 0);
  }

  return buildEvidence({
    tree,
    renovateConfigText,
    devcontainerText,
    configSyncLatestRunAt,
    hasDependencyDashboard,
    branchProtected: protection === null ? undefined : Boolean(protection),
    openSecurityAlertCount,
  });
}

/** Run async tasks with a small concurrency limit to respect rate limits. */
export async function pool(items, limit, worker) {
  const results = [];
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      results[current] = await worker(items[current], current);
    }
  });
  await Promise.all(runners);
  return results;
}

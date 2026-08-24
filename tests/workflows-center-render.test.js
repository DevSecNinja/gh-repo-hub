import { describe, expect, it } from "vitest";
import {
  applyWorkflowFilter,
  countWorkflowCategories,
  countWorkflowInventory,
  groupWorkflowsByRepo,
  renderWorkflowFilters,
  renderWorkflowsCenter,
} from "../assets/js/ui/workflows-center.js";

const NOW = new Date("2026-08-18T08:00:00Z");

function workflow(overrides = {}) {
  return {
    id: 1,
    repoFullName: "acme/alpha",
    name: "CI",
    path: ".github/workflows/ci.yml",
    url: "https://github.com/acme/alpha/actions/workflows/ci.yml",
    state: "active",
    isEnabled: true,
    fileAvailable: true,
    triggers: ["push"],
    schedules: [],
    triggersReadable: true,
    isScheduled: false,
    latestRun: {
      available: true,
      run: {
        event: "push",
        status: "completed",
        conclusion: "success",
        startedAt: "2026-08-18T07:30:00Z",
        url: "https://github.com/acme/alpha/actions/runs/1",
        isLatestFailed: false,
      },
    },
    ...overrides,
  };
}

function group(repoFullName, workflows, visibility = "public") {
  return {
    repoFullName,
    visibility,
    actionsUrl: `https://github.com/${repoFullName}/actions`,
    workflows,
  };
}

const groups = [
  group("acme/alpha", [
    workflow(),
    workflow({
      id: 2,
      name: "Nightly",
      path: ".github/workflows/nightly.yml",
      state: "disabled_manually",
      isEnabled: false,
      triggers: ["schedule", "workflow_dispatch"],
      schedules: ["0 3 * * *", "30 12 * * 1-5"],
      isScheduled: true,
      latestRun: {
        available: true,
        run: {
          event: "schedule",
          status: "completed",
          conclusion: "failure",
          startedAt: "2026-08-17T08:00:00Z",
          url: "https://github.com/acme/alpha/actions/runs/2",
          isLatestFailed: true,
        },
      },
    }),
  ]),
  group(
    "acme/beta",
    [
      workflow({
        id: 3,
        repoFullName: "acme/beta",
        name: "Release",
        path: ".github/workflows/release.yml",
        url: "https://github.com/acme/beta/actions/workflows/release.yml",
        latestRun: { available: true, run: null },
      }),
    ],
    "private",
  ),
];

describe("workflow grouping and counts", () => {
  it("groups alphabetically and sorts duplicate names by path", () => {
    const result = groupWorkflowsByRepo([
      workflow({ repoFullName: "zeta/repo", name: "Build", path: "z.yml" }),
      workflow({ repoFullName: "Acme/repo", name: "Deploy", path: "z.yml" }),
      workflow({ repoFullName: "Acme/repo", name: "Deploy", path: "a.yml" }),
    ]);
    expect(result.map((item) => item.repoFullName)).toEqual(["Acme/repo", "zeta/repo"]);
    expect(result[0].workflows.map((item) => item.path)).toEqual(["a.yml", "z.yml"]);
  });

  it("computes overall and stable category counts", () => {
    expect(countWorkflowInventory(groups)).toEqual({ workflowCount: 3, repoCount: 2 });
    expect(countWorkflowCategories(groups)).toEqual({
      all: 3,
      enabled: 2,
      disabled: 1,
      scheduled: 1,
      "latest-failed": 1,
    });
  });
});

describe("workflow filtering", () => {
  it.each([
    ["all", 3],
    ["enabled", 2],
    ["disabled", 1],
    ["scheduled", 1],
    ["latest-failed", 1],
  ])("applies the %s filter without mutating the source", (filter, count) => {
    const snapshot = structuredClone(groups);
    const result = applyWorkflowFilter(groups, filter);
    expect(countWorkflowInventory(result).workflowCount).toBe(count);
    expect(groups).toEqual(snapshot);
  });

  it("renders five count-bearing filters with one selected state", () => {
    const html = renderWorkflowFilters(groups, "scheduled");
    expect(html.match(/data-workflow-filter=/g)).toHaveLength(5);
    expect(html).toContain('data-workflow-filter="scheduled" aria-pressed="true"');
    expect(html).toContain("All <span>3</span>");
    expect(html).toContain("Scheduled <span>1</span>");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
});

describe("workflow center rendering", () => {
  it("renders repository/workflow ordering, links, counts, and detail fields", () => {
    const html = renderWorkflowsCenter(groups, { filter: "all", now: NOW });
    expect(html.indexOf("acme/alpha")).toBeLessThan(html.indexOf("acme/beta"));
    expect(html.indexOf(">CI<")).toBeLessThan(html.indexOf(">Nightly<"));
    expect(html).toContain("3 workflows across 2 repositories");
    expect(html).toContain(".github/workflows/nightly.yml");
    expect(html).toContain("Disabled");
    expect(html).toContain("schedule");
    expect(html).toContain("0 3 * * *");
    expect(html).toContain("UTC");
    expect(html).toContain("failure");
    expect(html).toContain('datetime="2026-08-17T08:00:00.000Z"');
    expect(html).toContain('href="https://github.com/acme/alpha/actions"');
    expect(html).toContain('href="https://github.com/acme/alpha/actions/workflows/ci.yml"');
    expect(html).toContain('href="https://github.com/acme/alpha/actions/runs/1"');
    expect(html).toContain("Never run");
  });

  it("escapes untrusted metadata in text and attributes", () => {
    const hostile = group('evil/"repo<script>', [
      workflow({
        repoFullName: 'evil/"repo<script>',
        name: '<img src=x onerror="alert(1)">',
        path: '"><script>alert(1)</script>',
        url: 'https://github.com/evil/repo/actions/workflows/x?name="bad"',
        triggers: ["<script>"],
        latestRun: { available: true, run: null },
      }),
    ]);
    const html = renderWorkflowsCenter([hostile], { now: NOW });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&quot;bad&quot;");
  });

  it("uses collision-free repository heading IDs for accessible labels", () => {
    const html = renderWorkflowsCenter([
      group("acme/foo.bar", [workflow({ repoFullName: "acme/foo.bar" })]),
      group("acme/foo-bar", [workflow({ repoFullName: "acme/foo-bar", id: 2 })]),
    ]);
    const ids = [...html.matchAll(/<h3 id="([^"]+)"/g)].map((match) => match[1]);
    const labels = [...html.matchAll(/aria-labelledby="([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(new Set(ids).size).toBe(2);
    expect(labels).toEqual(ids);
  });

  it("labels unavailable workflow details distinctly", () => {
    const html = renderWorkflowsCenter([
      group("acme/alpha", [
        workflow({ fileAvailable: false, triggersReadable: false }),
        workflow({
          id: 2,
          fileAvailable: true,
          triggersReadable: false,
          latestRun: { available: false, run: null },
        }),
      ]),
    ]);
    expect(html).toContain("Workflow file could not be read");
    expect(html).toContain("Trigger details unavailable");
    expect(html).toContain("Run details unavailable");
  });

  it("renders a non-error no-match state while filters remain separate and usable", () => {
    const html = renderWorkflowsCenter(groups, { filter: "unknown-filter" });
    expect(html).toContain("No workflows match this filter");
    expect(html).not.toContain('role="alert"');
  });

  it("renders distinct loading, empty, partial, failure, and freshness states", () => {
    expect(renderWorkflowsCenter([], { loading: true })).toContain("Loading workflow inventory");
    expect(renderWorkflowsCenter([])).toContain("No workflows found");
    expect(renderWorkflowsCenter([], { incomplete: true })).toContain(
      "Results may be incomplete",
    );
    const failed = renderWorkflowsCenter([], { unavailable: true });
    expect(failed).toContain('role="alert"');
    expect(failed).toContain("Workflow data is unavailable");
    expect(failed).toContain("data-workflows-retry");
    expect(
      renderWorkflowsCenter(groups, {
        refreshedAt: "2026-08-18T08:15:00Z",
      }),
    ).toContain("Workflows updated");
  });
});

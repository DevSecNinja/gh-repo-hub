import { describe, expect, it } from "vitest";
import {
  filterWorkflows,
  parseWorkflowTriggers,
  renderWorkflows,
} from "../assets/js/ui/workflows.js";

const workflows = [
  {
    repoFullName: "DevSecNinja/alpha",
    name: "CI",
    path: ".github/workflows/ci.yml",
    url: "https://github.com/DevSecNinja/alpha/actions/workflows/ci.yml",
    state: "active",
    triggers: ["push", "workflow_dispatch"],
    schedules: [],
    latestRun: {
      event: "push",
      status: "completed",
      conclusion: "success",
      createdAt: "2026-08-10T08:00:00Z",
      runStartedAt: "2026-08-10T08:01:00Z",
      url: "https://github.com/DevSecNinja/alpha/actions/runs/1",
    },
  },
  {
    repoFullName: "DevSecNinja/alpha",
    name: "Nightly",
    path: ".github/workflows/nightly.yml",
    url: "https://github.com/DevSecNinja/alpha/actions/workflows/nightly.yml",
    state: "disabled_inactivity",
    triggers: ["schedule"],
    schedules: ["17 2 * * *"],
    latestRun: {
      event: "schedule",
      status: "completed",
      conclusion: "failure",
      createdAt: "2026-08-01T02:17:00Z",
      url: "https://github.com/DevSecNinja/alpha/actions/runs/2",
    },
  },
];

describe("parseWorkflowTriggers", () => {
  it("extracts block triggers and every cron schedule", () => {
    const parsed = parseWorkflowTriggers(`
name: Nightly
on:
  push:
    branches: [main]
  schedule:
    - cron: "17 2 * * *"
    - cron: '0 8 * * 1'
  workflow_dispatch:
`);
    expect(parsed.triggers).toEqual(["push", "schedule", "workflow_dispatch"]);
    expect(parsed.schedules).toEqual(["17 2 * * *", "0 8 * * 1"]);
  });

  it("supports inline event arrays and quoted on keys", () => {
    expect(parseWorkflowTriggers(`"on": [push, pull_request]`)).toEqual({
      triggers: ["push", "pull_request"],
      schedules: [],
    });
  });
});

describe("workflow view", () => {
  it("filters disabled, scheduled, and failed workflows", () => {
    expect(filterWorkflows(workflows, "disabled")).toEqual([workflows[1]]);
    expect(filterWorkflows(workflows, "scheduled")).toEqual([workflows[1]]);
    expect(filterWorkflows(workflows, "failed")).toEqual([workflows[1]]);
  });

  it("renders state, triggers, schedules, and latest-run metadata", () => {
    const html = renderWorkflows(workflows, { now: Date.parse("2026-08-10T10:00:00Z") });
    expect(html).toContain('aria-label="Filter workflows"');
    expect(html).toContain("Disabled Inactivity");
    expect(html).toContain("17 2 * * *");
    expect(html).toContain("Last push");
    expect(html).toContain("Failure");
    expect(html).toContain("2 workflows across 1 repositories");
  });
});

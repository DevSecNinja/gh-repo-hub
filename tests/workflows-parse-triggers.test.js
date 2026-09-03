import { describe, expect, it } from "vitest";
import { parseWorkflowTriggers } from "../assets/js/workflows/parse-triggers.js";

describe("parseWorkflowTriggers", () => {
  it("parses scalar and flow-sequence on values", () => {
    expect(parseWorkflowTriggers("name: CI\non: push\njobs: {}")).toEqual({
      triggers: ["push"],
      schedules: [],
      readable: true,
    });
    expect(parseWorkflowTriggers('on: [push, "pull_request", workflow_dispatch]\njobs: {}')).toEqual({
      triggers: ["push", "pull_request", "workflow_dispatch"],
      schedules: [],
      readable: true,
    });
  });

  it("parses a block mapping without mistaking nested configuration for triggers", () => {
    const result = parseWorkflowTriggers(`
name: CI
on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:
jobs: {}
`);
    expect(result).toEqual({
      triggers: ["push", "pull_request", "workflow_dispatch"],
      schedules: [],
      readable: true,
    });

  });

  it("ignores nested on keys and reads only the top-level workflow trigger key", () => {
    expect(
      parseWorkflowTriggers("name: CI\nenv:\n  on: push\non: workflow_dispatch\njobs: {}"),
    ).toEqual({
      triggers: ["workflow_dispatch"],
      schedules: [],
      readable: true,
    });
  });

  it("captures every schedule expression exactly as written", () => {
    const result = parseWorkflowTriggers(`
on:
  push:
  schedule:
    - cron: '0 3 * * *'
    - cron: "30 12 * * 1-5"
jobs: {}
`);
    expect(result).toEqual({
      triggers: ["push", "schedule"],
      schedules: ["0 3 * * *", "30 12 * * 1-5"],
      readable: true,
    });

  });

  it("treats a comment after the top-level on key as an empty block value", () => {
    expect(parseWorkflowTriggers("on: # yamllint disable-line\n  push:\n  workflow_dispatch:"))
      .toEqual({
        triggers: ["push", "workflow_dispatch"],
        schedules: [],
        readable: true,
      });
  });

  it.each([
    ["missing on", "name: CI\njobs: {}"],
    ["flow mapping", "on: { push: {} }\njobs: {}"],
    ["alias", "on: *shared-triggers\njobs: {}"],
    ["anchor", "on: &shared\n  push:\njobs: {}"],
    ["multi-document", "---\non: push\n---\non: pull_request"],
    ["empty", ""],
    ["null", null],
  ])("returns an unreadable result for %s", (_name, yaml) => {
    expect(parseWorkflowTriggers(yaml)).toEqual({
      triggers: [],
      schedules: [],
      readable: false,
    });
  });

  it("never throws for malformed input", () => {
    expect(() => parseWorkflowTriggers({ on: "push" })).not.toThrow();
    expect(parseWorkflowTriggers({ on: "push" }).readable).toBe(false);
  });
});

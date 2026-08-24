import { describe, expect, it } from "vitest";
import { WORKFLOW_FAILED_CONCLUSIONS } from "../assets/js/config.js";
import { classifyWorkflow } from "../assets/js/workflows/classify.js";

function workflow(overrides = {}) {
  return {
    state: "active",
    schedules: [],
    latestRun: { available: true, run: null },
    ...overrides,
  };
}

describe("classifyWorkflow", () => {
  it("classifies only the active state as enabled", () => {
    expect(classifyWorkflow(workflow({ state: "active" })).isEnabled).toBe(true);
    for (const state of [
      "disabled_manually",
      "disabled_inactivity",
      "disabled_fork",
      "future_disabled_state",
      null,
    ]) {
      expect(classifyWorkflow(workflow({ state })).isEnabled).toBe(false);
    }
  });

  it("classifies schedules from one or more cron expressions", () => {
    expect(classifyWorkflow(workflow({ schedules: [] })).isScheduled).toBe(false);
    expect(classifyWorkflow(workflow({ schedules: ["0 3 * * *"] })).isScheduled).toBe(true);
    expect(classifyWorkflow(workflow({ schedules: ["0 3 * * *", "30 12 * * 1-5"] })).isScheduled).toBe(true);
  });

  it.each(WORKFLOW_FAILED_CONCLUSIONS)(
    "marks completed %s runs as latest failed",
    (conclusion) => {
      const result = classifyWorkflow(
        workflow({
          latestRun: {
            available: true,
            run: { status: "completed", conclusion },
          },
        }),
      );
      expect(result.latestRun.run.isLatestFailed).toBe(true);
    },
  );

  it.each(["success", "neutral", "skipped", null])(
    "does not mark completed %s runs as latest failed",
    (conclusion) => {
      const result = classifyWorkflow(
        workflow({
          latestRun: {
            available: true,
            run: { status: "completed", conclusion },
          },
        }),
      );
      expect(result.latestRun.run.isLatestFailed).toBe(false);
    },
  );

  it.each(["queued", "in_progress"])("never treats a %s run as failed", (status) => {
    const result = classifyWorkflow(
      workflow({
        latestRun: {
          available: true,
          run: { status, conclusion: "failure" },
        },
      }),
    );
    expect(result.latestRun.run.isLatestFailed).toBe(false);
  });

  it("preserves never-run and unavailable-run states", () => {
    expect(
      classifyWorkflow(workflow({ latestRun: { available: true, run: null } })).latestRun,
    ).toEqual({ available: true, run: null });
    expect(
      classifyWorkflow(workflow({ latestRun: { available: false, run: null } })).latestRun,
    ).toEqual({ available: false, run: null });
  });
});

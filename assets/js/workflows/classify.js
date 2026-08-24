import { WORKFLOW_FAILED_CONCLUSIONS } from "../config.js";

const FAILED_CONCLUSIONS = new Set(WORKFLOW_FAILED_CONCLUSIONS);

/**
 * Add the operational flags used by the Workflows filters while preserving the
 * tagged never-run/unavailable-run distinction.
 */
export function classifyWorkflow(workflow, _now = Date.now()) {
  const source = workflow || {};
  const latestRun = source.latestRun;
  let classifiedRun = { available: false, run: null };

  if (latestRun?.available === true) {
    classifiedRun =
      latestRun.run == null
        ? { available: true, run: null }
        : {
            available: true,
            run: {
              ...latestRun.run,
              isLatestFailed:
                latestRun.run.status === "completed" &&
                FAILED_CONCLUSIONS.has(latestRun.run.conclusion),
            },
          };
  }

  return {
    isEnabled: source.state === "active",
    isScheduled: Array.isArray(source.schedules) && source.schedules.length > 0,
    latestRun: classifiedRun,
  };
}

import { describe, it, expect } from "vitest";
import { classifyRenovatePR } from "../assets/js/renovate/classify.js";

// FR-214/FR-215/FR-217: classification powering the command-center's two filters.
// The needsAction boundary is fractional-precise (hoursOpen > 168), not floored ageDays.

const NOW = new Date("2026-07-11T12:00:00Z");

function prCreatedHoursAgo(hours, title = "Update dependency foo to v2") {
  return {
    title,
    createdAt: new Date(NOW.getTime() - hours * 60 * 60 * 1000).toISOString(),
    author: "renovate[bot]",
  };
}

describe("classifyRenovatePR", () => {
  it("detects the [automerge] marker anywhere in the title", () => {
    expect(classifyRenovatePR({ title: "[automerge] Update foo", createdAt: NOW }, NOW).isAutomerge).toBe(true);
    // Renovate's real convention is a trailing marker.
    expect(
      classifyRenovatePR({ title: "chore(deps): lock file maintenance [automerge]", createdAt: NOW }, NOW).isAutomerge,
    ).toBe(true);
    expect(classifyRenovatePR({ title: "Update foo", createdAt: NOW }, NOW).isAutomerge).toBe(false);
  });

  it("computes ageDays as a floored day count for display", () => {
    expect(classifyRenovatePR(prCreatedHoursAgo(0), NOW).ageDays).toBe(0);
    expect(classifyRenovatePR(prCreatedHoursAgo(47), NOW).ageDays).toBe(1);
    expect(classifyRenovatePR(prCreatedHoursAgo(180), NOW).ageDays).toBe(7);
  });

  it("uses the fractional-precise hoursOpen > 168 boundary for needsAction", () => {
    expect(classifyRenovatePR(prCreatedHoursAgo(167), NOW).needsAction).toBe(false);
    // Exactly 168h is NOT needsAction (strictly greater than).
    expect(classifyRenovatePR(prCreatedHoursAgo(168), NOW).needsAction).toBe(false);
    expect(classifyRenovatePR(prCreatedHoursAgo(169), NOW).needsAction).toBe(true);
  });

  it("treats a PR open 7 days + a few hours (ageDays == 7) as needsAction", () => {
    const pr = prCreatedHoursAgo(172); // 7 days + 4 hours
    const result = classifyRenovatePR(pr, NOW);
    expect(result.ageDays).toBe(7);
    expect(result.hoursOpen).toBeGreaterThan(168);
    expect(result.needsAction).toBe(true);
  });

  it("never marks an auto-merge PR as needsAction regardless of age", () => {
    const pr = prCreatedHoursAgo(1000, "[automerge] Update foo");
    const result = classifyRenovatePR(pr, NOW);
    expect(result.isAutomerge).toBe(true);
    expect(result.needsAction).toBe(false);
  });
});

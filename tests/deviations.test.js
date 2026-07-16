import { describe, it, expect } from "vitest";
import { collectDeviations, renderDeviations } from "../assets/js/ui/deviations.js";
import { renderRepoCard } from "../assets/js/ui/repo-card.js";

const repos = [
  { name: "alpha", fullName: "DevSecNinja/alpha", visibility: "public" },
  { name: "beta", fullName: "DevSecNinja/beta", visibility: "private" },
  { name: "mine", fullName: "SomeoneElse/mine", visibility: "private" },
];

const compliance = {
  "DevSecNinja/alpha": {
    status: "Deviating",
    results: [
      { checkId: "renovate-config", status: "fail", detail: "no Renovate config found" },
      { checkId: "homepage", status: "fail", detail: "homepage unset" },
      { checkId: "readme", status: "pass", detail: null },
    ],
  },
  "DevSecNinja/beta": {
    status: "Warning",
    results: [
      { checkId: "renovate-config", status: "fail", detail: "does not extend github>DevSecNinja/.github" },
      { checkId: "devcontainer", status: "warn", detail: "image is not the pinned dotfiles-devcontainer" },
    ],
  },
  "SomeoneElse/mine": {
    status: "Deviating",
    results: [{ checkId: "license", status: "fail", detail: "no license" }],
  },
};

describe("collectDeviations", () => {
  it("groups failing/warning checks by deviation type", () => {
    const groups = collectDeviations(repos, compliance, "DevSecNinja");
    const byId = Object.fromEntries(groups.map((g) => [g.checkId, g]));

    expect(byId["renovate-config"].repos.map((r) => r.name)).toEqual(["alpha", "beta"]);
    expect(byId["renovate-config"].status).toBe("fail");
    expect(byId["homepage"].repos).toHaveLength(1);
    expect(byId["devcontainer"].status).toBe("warn");
  });

  it("excludes repos not owned by the showcase owner", () => {
    const groups = collectDeviations(repos, compliance, "DevSecNinja");
    expect(groups.find((g) => g.checkId === "license")).toBeUndefined();
  });

  it("ignores passing checks", () => {
    const groups = collectDeviations(repos, compliance, "DevSecNinja");
    expect(groups.find((g) => g.checkId === "readme")).toBeUndefined();
  });

  it("orders fail groups before warn groups", () => {
    const groups = collectDeviations(repos, compliance, "DevSecNinja");
    const failIdx = groups.findIndex((g) => g.status === "fail");
    const warnIdx = groups.findIndex((g) => g.status === "warn");
    expect(failIdx).toBeLessThan(warnIdx);
  });
});

describe("renderDeviations", () => {
  it("prompts to sign in when unauthenticated", () => {
    expect(renderDeviations([], { authenticated: false })).toContain("Sign in");
  });

  it("shows a celebratory empty state when authenticated with no deviations", () => {
    expect(renderDeviations([], { authenticated: true })).toContain("No deviations");
  });

  it("lists each deviation group with its repos and reasons", () => {
    const groups = collectDeviations(repos, compliance, "DevSecNinja");
    const html = renderDeviations(groups, { authenticated: true });
    expect(html).toContain("Renovate config");
    expect(html).toContain("no Renovate config found");
    expect(html).toContain("https://github.com/DevSecNinja/alpha");
  });
});

describe("renderRepoCard compliance disclosure", () => {
  it("keeps the private pill inside the disclosure summary so it stays aligned", () => {
    const html = renderRepoCard(
      { name: "alpha", fullName: "DevSecNinja/alpha", visibility: "private" },
      { private: true, compliance: compliance["DevSecNinja/alpha"] },
    );
    const summary = html.slice(html.indexOf("<summary"), html.indexOf("</summary>"));
    expect(summary).toContain("badge-private");
    expect(summary).toContain("compliance-badge--deviating");
  });

  it("renders a plain pill for an Unmanaged compliance object", () => {
    const html = renderRepoCard(
      { name: "alpha", fullName: "DevSecNinja/alpha" },
      { compliance: { status: "Unmanaged", results: [] } },
    );
    expect(html).not.toContain("<details");
    expect(html).toContain("compliance-badge--unmanaged");
  });
});

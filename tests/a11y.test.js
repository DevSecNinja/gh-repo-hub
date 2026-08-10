// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import axe from "axe-core";
import { renderProfile } from "../assets/js/ui/profile.js";
import { renderControls } from "../assets/js/ui/controls.js";
import { renderShowcase } from "../assets/js/ui/showcase.js";
import { renderFooter } from "../assets/js/ui/footer.js";
import { renderViewToggle } from "../assets/js/ui/view-toggle.js";
import { renderAuthControls } from "../assets/js/ui/auth-controls.js";
import { renderTokenEntry } from "../assets/js/ui/token-entry.js";
import { renderComplianceBadge } from "../assets/js/ui/compliance-badge.js";
import { renderRenovateCenter, classifyAll } from "../assets/js/ui/renovate-center.js";
import { renderWorkflows } from "../assets/js/ui/workflows.js";

const profile = {
  login: "DevSecNinja",
  name: "Jean-Paul",
  bio: "Builder of things",
  avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
  htmlUrl: "https://github.com/DevSecNinja",
  company: "@Microsoft",
  location: "NL",
  blog: "https://example.com",
  followers: 25,
  publicRepos: 47,
};

const repos = [
  {
    name: "alpha",
    fullName: "DevSecNinja/alpha",
    description: "First project",
    homepage: "https://alpha.example",
    topics: ["pwa", "unmanaged"],
    stars: 12,
    language: "TypeScript",
  },
  {
    name: "beta",
    fullName: "DevSecNinja/beta",
    description: null,
    homepage: null,
    topics: [],
    stars: 0,
    language: null,
  },
];

function mount() {
  document.documentElement.lang = "en";
  document.body.innerHTML = `
    <a class="skip-link" href="#main">Skip to content</a>
    <header class="site-header"><div id="profile"></div></header>
    <main id="main">
      <h2 class="section-title">Projects</h2>
      <div id="controls"></div>
      <div class="toolbar">
        <p id="result-count" role="status" aria-live="polite"></p>
        <div id="view-toggle"></div>
      </div>
      <section id="repo-grid" aria-label="Projects"></section>
    </main>
    <footer class="site-footer"><div id="build-footer"></div></footer>`;
  document.getElementById("profile").innerHTML = renderProfile(profile);
  document.getElementById("controls").innerHTML = renderControls("name");
  document.getElementById("view-toggle").innerHTML = renderViewToggle("cards");
  document.getElementById("build-footer").innerHTML = renderFooter("abc123def456-20260101000000");
  renderShowcase(
    document.getElementById("repo-grid"),
    document.getElementById("result-count"),
    repos,
    "",
  );
}

describe("accessibility", () => {
  it("has no axe violations", async () => {
    mount();
    const results = await axe.run(document.body, {
      // jsdom cannot compute layout, so color-contrast is unreliable here.
      rules: { "color-contrast": { enabled: false } },
    });
    if (results.violations.length > 0) {
      console.error(
        JSON.stringify(
          results.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.html) })),
          null,
          2,
        ),
      );
    }
    expect(results.violations).toEqual([]);
  });

  it("gives the search input an accessible name", () => {
    mount();
    expect(document.getElementById("search-input")).toBeTruthy();
    expect(document.querySelector('label[for="search-input"]')).toBeTruthy();
  });

  it("gives the avatar meaningful alt text", () => {
    mount();
    expect(document.querySelector(".profile__avatar").getAttribute("alt")).toContain(
      "Jean-Paul",
    );
  });
});

describe("accessibility — authenticated UI", () => {
  const compliance = {
    status: "Warning",
    results: [
      { checkId: "renovate-config", status: "pass", detail: null },
      { checkId: "ci-cd", status: "warn", detail: "ci-cd.yml workflow missing" },
      { checkId: "branch-protection", status: "unknown", detail: "requires sign-in" },
    ],
  };

  const prs = classifyAll(
    [
      {
        repoFullName: "DevSecNinja/alpha",
        number: 1,
        title: "Update dependency foo to v2",
        url: "https://github.com/DevSecNinja/alpha/pull/1",
        createdAt: "2026-06-01T00:00:00Z",
      },
      {
        repoFullName: "DevSecNinja/beta",
        number: 2,
        title: "[automerge] Update bar",
        url: "https://github.com/DevSecNinja/beta/pull/2",
        createdAt: "2026-07-10T00:00:00Z",
      },
    ],
    Date.parse("2026-07-11T00:00:00Z"),
  );

  function mountAuth() {
    document.documentElement.lang = "en";
    document.body.innerHTML = `
      <header class="site-header">
        <div id="auth-controls"></div>
      </header>
      <main id="main">
        <div id="token-entry"></div>
        <section id="repo-grid" aria-label="Projects"></section>
        <section id="renovate-center" class="renovate-center"></section>
        <section id="workflows-center" class="workflows-center"></section>
      </main>`;
    document.getElementById("auth-controls").innerHTML = renderAuthControls({
      authenticated: true,
      userLogin: "DevSecNinja",
    });
    document.getElementById("token-entry").innerHTML = renderTokenEntry();
    document.getElementById("repo-grid").innerHTML =
      `<article class="repo-card"><div class="repo-card__header">` +
      `<h3 class="repo-card__name">alpha</h3>${renderComplianceBadge(compliance, "alpha")}</div></article>`;
    document.getElementById("renovate-center").innerHTML = renderRenovateCenter(prs, {
      filter: "all",
    });
    document.getElementById("workflows-center").innerHTML = renderWorkflows([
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
          createdAt: "2026-07-10T00:00:00Z",
          url: "https://github.com/DevSecNinja/alpha/actions/runs/1",
        },
      },
    ]);
  }

  it("has no axe violations across auth control, token entry, compliance badge, and Renovate center", async () => {
    mountAuth();
    const results = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    if (results.violations.length > 0) {
      console.error(
        JSON.stringify(
          results.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.html) })),
          null,
          2,
        ),
      );
    }
    expect(results.violations).toEqual([]);
  });

  it("exposes the Renovate filters as pressed-state buttons", () => {
    mountAuth();
    const buttons = document.querySelectorAll("[data-renovate-filter]");
    expect(buttons.length).toBe(4);
    buttons.forEach((btn) => expect(btn.getAttribute("aria-pressed")).toMatch(/true|false/));
  });
});

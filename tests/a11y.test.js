// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import axe from "axe-core";
import { renderProfile } from "../assets/js/ui/profile.js";
import { renderControls } from "../assets/js/ui/controls.js";
import { renderShowcase } from "../assets/js/ui/showcase.js";
import { renderFooter } from "../assets/js/ui/footer.js";
import { renderViewToggle } from "../assets/js/ui/view-toggle.js";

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

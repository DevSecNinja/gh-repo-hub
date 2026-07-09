import { describe, it, expect } from "vitest";
import {
  renderRepoCard,
  renderTopics,
  escapeHtml,
} from "../assets/js/ui/repo-card.js";

const base = {
  name: "public-app",
  fullName: "DevSecNinja/public-app",
  description: "A public app",
  homepage: "https://example.com",
  topics: ["pwa"],
  stars: 42,
  language: "JavaScript",
};

describe("renderRepoCard (showcase)", () => {
  it("renders a Visit site link with a globe icon only when a homepage is set", () => {
    const withSite = renderRepoCard(base);
    expect(withSite).toContain('href="https://example.com"');
    expect(withSite).toMatch(/<svg[^>]*>[\s\S]*<\/svg>\s*<span>Visit site<\/span>/);
    expect(withSite).not.toContain("Visit site →");
    const withoutSite = renderRepoCard({ ...base, homepage: null });
    expect(withoutSite).not.toContain("Visit site");
    expect(withoutSite).toContain("View on GitHub");
  });

  it("includes a GitHub icon before the View on GitHub link", () => {
    const html = renderRepoCard(base);
    expect(html).toMatch(/<svg[^>]*>[\s\S]*<\/svg>\s*<span>View on GitHub<\/span>/);
  });

  it("shows the star count", () => {
    expect(renderRepoCard(base)).toContain(">42<");
    expect(renderRepoCard(base)).toContain("repo-card__stars");
  });

  it("shows the primary language with a color dot when present", () => {
    const html = renderRepoCard(base);
    expect(html).toContain("JavaScript");
    expect(html).toContain("lang-dot");
    const noLang = renderRepoCard({ ...base, language: null });
    expect(noLang).not.toContain("lang-dot");
  });

  it("shows a fork badge only for forked repositories", () => {
    expect(renderRepoCard(base)).not.toContain("fork-badge");
    const forked = renderRepoCard({ ...base, isFork: true });
    expect(forked).toContain("fork-badge");
    expect(forked).toContain("(fork)");
  });

  it("makes the title link to the GitHub repository", () => {
    expect(renderRepoCard(base)).toMatch(
      /<h3 class="repo-card__name"><a href="https:\/\/github.com\/DevSecNinja\/public-app"/,
    );
  });

  it("always links to the GitHub repository", () => {
    expect(renderRepoCard(base)).toContain(
      'href="https://github.com/DevSecNinja/public-app"',
    );
  });

  it("shows the unmanaged badge only when the topic is present", () => {
    expect(renderRepoCard(base)).not.toContain("badge-unmanaged");
    expect(renderRepoCard({ ...base, topics: ["pwa", "unmanaged"] })).toContain(
      "badge-unmanaged",
    );
  });

  it("does not render the unmanaged topic as a normal chip", () => {
    const html = renderTopics(["pwa", "unmanaged"]);
    expect(html).toContain("pwa");
    expect(html).not.toContain(">unmanaged<");
  });

  it("escapes HTML to prevent injection", () => {
    const html = renderRepoCard({ ...base, description: "<img src=x onerror=alert(1)>" });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(escapeHtml("a&b")).toBe("a&amp;b");
  });
});

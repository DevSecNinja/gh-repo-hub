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
};

describe("renderRepoCard (showcase)", () => {
  it("renders a Visit site link only when a homepage is set", () => {
    const withSite = renderRepoCard(base);
    expect(withSite).toContain('href="https://example.com"');
    expect(withSite).toContain("Visit site");

    const withoutSite = renderRepoCard({ ...base, homepage: null });
    expect(withoutSite).not.toContain("Visit site");
    expect(withoutSite).toContain("View on GitHub");
  });

  it("always links to the GitHub repository", () => {
    expect(renderRepoCard(base)).toContain(
      'href="https://github.com/DevSecNinja/public-app"',
    );
  });

  it("shows no activity statistics", () => {
    const html = renderRepoCard(base);
    expect(html).not.toMatch(/last (commit|push)/i);
    expect(html).not.toContain("repo-card__meta");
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

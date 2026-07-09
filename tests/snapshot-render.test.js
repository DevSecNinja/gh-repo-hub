import { describe, it, expect } from "vitest";
import {
  renderRepoCard,
  renderTopics,
  formatDate,
  escapeHtml,
} from "../assets/js/ui/repo-card.js";

const base = {
  name: "public-app",
  fullName: "DevSecNinja/public-app",
  description: "A public app",
  homepage: "https://example.com",
  topics: ["pwa"],
  lastCommitAt: "2026-06-01T09:59:00Z",
  lastPushAt: "2026-06-01T10:00:00Z",
};

describe("renderRepoCard", () => {
  it("renders a site link only when a homepage is set", () => {
    const withSite = renderRepoCard(base);
    expect(withSite).toContain('href="https://example.com"');
    expect(withSite).toContain("Site");

    const withoutSite = renderRepoCard({ ...base, homepage: null });
    expect(withoutSite).not.toContain("repo-card__site");
  });

  it("shows the unmanaged badge only when the topic is present", () => {
    const managed = renderRepoCard(base);
    expect(managed).not.toContain("badge-unmanaged");

    const unmanaged = renderRepoCard({ ...base, topics: ["pwa", "unmanaged"] });
    expect(unmanaged).toContain("badge-unmanaged");
  });

  it("does not render the unmanaged topic as a normal chip", () => {
    const html = renderTopics(["pwa", "unmanaged"]);
    expect(html).toContain("pwa");
    expect(html).not.toContain(">unmanaged<");
  });

  it("formats dates and falls back to a dash", () => {
    expect(formatDate("2026-06-01T10:00:00Z")).toBe("2026-06-01");
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not-a-date")).toBe("—");
  });

  it("escapes HTML to prevent injection", () => {
    const html = renderRepoCard({ ...base, description: "<img src=x onerror=alert(1)>" });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(escapeHtml("a&b")).toBe("a&amp;b");
  });
});

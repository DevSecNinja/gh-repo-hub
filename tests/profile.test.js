import { describe, it, expect } from "vitest";
import { renderProfile } from "../assets/js/ui/profile.js";

const base = {
  login: "DevSecNinja",
  name: "Jean-Paul",
  bio: "Builder",
  avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
  htmlUrl: "https://github.com/DevSecNinja",
  followers: 25,
  publicRepos: 47,
  archivedCount: 0,
};

describe("renderProfile", () => {
  it("returns an empty string for a null profile", () => {
    expect(renderProfile(null)).toBe("");
  });

  it("shows public repos without an archived suffix when none are archived", () => {
    const html = renderProfile(base);
    expect(html).toContain("47 public repos");
    expect(html).not.toContain("archived");
  });

  it("appends the archived count when there are archived repos", () => {
    expect(renderProfile({ ...base, archivedCount: 5 })).toContain(
      "47 public repos (5 archived)",
    );
  });

  it("puts a GitHub icon before the handle and a globe icon before the blog", () => {
    const html = renderProfile({ ...base, blog: "https://example.com" });
    expect(html).toMatch(/class="profile__link"[^>]*>\s*<svg[\s\S]*?<span>@DevSecNinja<\/span>/);
    expect(html).toMatch(/<svg[\s\S]*?<span>https:\/\/example\.com<\/span>/);
  });

  it("renders the avatar with an accessible alt", () => {
    expect(renderProfile(base)).toContain("alt=\"Jean-Paul's avatar\"");
  });
});

// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import * as session from "../assets/js/auth/session.js";

beforeEach(() => {
  window.localStorage.clear();
});

describe("auth session store (localStorage PAT)", () => {
  it("stores the token in localStorage", () => {
    session.saveSession({ token: "github_pat_readonly", userLogin: "octocat" });
    const raw = JSON.stringify(window.localStorage);
    expect(raw).toContain("github_pat_readonly");
  });

  it("loads a stored session and derives authenticated=true", () => {
    session.saveSession({ token: "github_pat_readonly", userLogin: "octocat" });
    const loaded = session.getSession();
    expect(loaded).not.toBeNull();
    expect(loaded.token).toBe("github_pat_readonly");
    expect(loaded.userLogin).toBe("octocat");
    expect(session.isAuthenticated()).toBe(true);
  });

  it("persists across reloads (localStorage, not sessionStorage)", () => {
    session.saveSession({ token: "github_pat_readonly", userLogin: "octocat" });
    // The token must NOT be in sessionStorage — persistence is via localStorage.
    expect(JSON.stringify(window.sessionStorage)).not.toContain("github_pat_readonly");
    expect(window.localStorage.getItem("repo-hub:session")).toContain("github_pat_readonly");
  });

  it("returns null when no token is stored", () => {
    expect(session.getSession()).toBeNull();
    expect(session.isAuthenticated()).toBe(false);
  });

  it("clears localStorage and signals dropping private state on sign-out", () => {
    session.saveSession({ token: "github_pat_readonly", userLogin: "octocat" });
    const dropped = vi.fn();
    const unsubscribe = session.onSignOut(dropped);

    session.clearSession();

    expect(session.getSession()).toBeNull();
    expect(JSON.stringify(window.localStorage)).not.toContain("github_pat_readonly");
    expect(dropped).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it("never exposes a write/state-changing capability", () => {
    const writeNames = /^(post|put|patch|delete|create|update|mutate|write)/i;
    for (const key of Object.keys(session)) {
      expect(key).not.toMatch(writeNames);
    }
  });
});

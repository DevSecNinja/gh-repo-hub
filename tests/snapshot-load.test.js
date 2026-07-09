import { describe, it, expect, vi, afterEach } from "vitest";
import { loadSnapshot } from "../assets/js/snapshot.js";

function mockFetchOnce(body, ok = true, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok,
      status,
      json: async () => body,
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadSnapshot", () => {
  it("passes through profile, generatedAt, and repositories", async () => {
    mockFetchOnce({
      generatedAt: "2026-07-09T12:00:00Z",
      profile: { login: "DevSecNinja", name: "Jean-Paul" },
      repositories: [{ name: "a", fullName: "o/a", topics: [], lastPushAt: "2026-01-01T00:00:00Z" }],
    });
    const snap = await loadSnapshot();
    expect(snap.profile).toEqual({ login: "DevSecNinja", name: "Jean-Paul" });
    expect(snap.generatedAt).toBe("2026-07-09T12:00:00Z");
    expect(snap.repositories).toHaveLength(1);
  });

  it("defaults profile to null when absent", async () => {
    mockFetchOnce({ generatedAt: "x", repositories: [] });
    const snap = await loadSnapshot();
    expect(snap.profile).toBeNull();
  });

  it("throws on a non-ok response", async () => {
    mockFetchOnce({}, false, 404);
    await expect(loadSnapshot()).rejects.toThrow(/404/);
  });

  it("throws when the payload is malformed", async () => {
    mockFetchOnce({ nope: true });
    await expect(loadSnapshot()).rejects.toThrow(/malformed/);
  });
});

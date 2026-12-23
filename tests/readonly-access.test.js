import { describe, it, expect } from "vitest";
import { createGitHubClient, decodeContent } from "../assets/js/github/client.js";

// SC-206 / FR-204: prove the live authenticated client is strictly READ-ONLY.
// Drive every request path and assert (a) every issued HTTP request uses GET and
// (b) the client exposes NO write/state-changing method.

function recordingFetch(calls, body = []) {
  return async (url, options = {}) => {
    calls.push({ url: String(url), method: options.method || "GET" });
    return {
      ok: true,
      status: 200,
      json: async () => body,
      text: async () => JSON.stringify(body),
      headers: { get: () => null },
    };
  };
}

describe("read-only GitHub client (SC-206)", () => {
  it("issues only GET requests across every read path", async () => {
    const calls = [];
    const client = createGitHubClient({
      token: "ghu_readonly",
      fetchImpl: recordingFetch(calls),
      apiBase: "https://api.github.test",
    });

    // Exercise the full read surface (repos, files, workflows, PRs).
    await client.listOwnerRepositories();
    await client.getFileContent("o", "r", ".github/workflows/ci.yml");
    await client.listWorkflows("o", "r");
    await client.listWorkflowInventory("o", "r");
    await client.getWorkflowRunSummary("o", "r", 42);
    await client.listOpenPullRequests("o", "r");

    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call.method).toBe("GET");
    }
  });

  it("exposes no write/state-changing method", () => {
    const client = createGitHubClient({ token: "ghu_readonly", fetchImpl: recordingFetch([]) });
    const writeNames = /(^|_)(post|put|patch|delete|create|update|merge|close|dispatch|mutate|write)/i;
    for (const key of Object.keys(client)) {
      if (typeof client[key] === "function") {
        expect(key).not.toMatch(writeNames);
      }
    }
  });

  it("degrades gracefully (returns, never throws) on auth-gated 403/404", async () => {
    const deny = async () => ({
      ok: false,
      status: 403,
      json: async () => ({ message: "Forbidden" }),
      text: async () => "Forbidden",
      headers: { get: () => null },
    });
    const client = createGitHubClient({ token: "ghu_readonly", fetchImpl: deny });
    await expect(client.getFileContent("o", "r", ".github/workflows/ci.yml")).resolves.toBeNull();
    await expect(client.listWorkflows("o", "r")).resolves.toEqual([]);
    await expect(client.listWorkflowInventory("o", "r")).resolves.toEqual({
      workflows: [],
      incomplete: true,
      unavailable: true,
    });
    await expect(client.getWorkflowRunSummary("o", "r", 42)).resolves.toEqual({
      available: false,
      run: null,
    });
  });

  it("signals authentication loss on 401 responses without changing read contracts", async () => {
    let unauthorizedCalls = 0;
    const deny = async () => ({
      ok: false,
      status: 401,
      json: async () => ({ message: "Bad credentials" }),
      headers: { get: () => null },
    });
    const client = createGitHubClient({
      token: "expired",
      fetchImpl: deny,
      onUnauthorized: () => {
        unauthorizedCalls += 1;
      },
    });

    await expect(client.getWorkflowRunSummary("o", "r", 42)).resolves.toEqual({
      available: false,
      run: null,
    });
    await expect(client.listWorkflowInventory("o", "r")).resolves.toEqual({
      workflows: [],
      incomplete: true,
      unavailable: true,
    });
    expect(unauthorizedCalls).toBe(2);
  });
});

describe("decodeContent", () => {
  it("decodes a base64 Contents API payload", () => {
    const encoded = Buffer.from("hello world", "utf-8").toString("base64");
    expect(decodeContent({ content: encoded, encoding: "base64" })).toBe("hello world");
  });

  it("returns null for missing content", () => {
    expect(decodeContent(null)).toBeNull();
    expect(decodeContent({})).toBeNull();
  });
});

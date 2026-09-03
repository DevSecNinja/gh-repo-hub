import { describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../assets/js/github/client.js";
import { gatherWorkflowInventory } from "../assets/js/github/workflows.js";
import { loadWorkflows } from "../assets/js/auth/init.js";

function response(data, { ok = true, status = 200, link = null } = {}) {
  return {
    ok,
    status,
    json: async () => data,
    headers: { get: (name) => (name.toLowerCase() === "link" ? link : null) },
  };
}

function rawWorkflow(id, name, path = `.github/workflows/${id}.yml`) {
  return {
    id,
    name,
    path,
    state: "active",
    html_url: `https://github.com/acme/repo/actions/workflows/${id}`,
  };
}

function content(text = "on: push") {
  return { encoding: "base64", content: Buffer.from(text).toString("base64") };
}

function clientWith(overrides = {}) {
  return {
    listWorkflowInventory: vi.fn().mockResolvedValue({
      workflows: [],
      incomplete: false,
      unavailable: false,
    }),
    getFileContent: vi.fn().mockResolvedValue(content()),
    getWorkflowRunSummary: vi.fn().mockResolvedValue({ available: true, run: null }),
    ...overrides,
  };
}

describe("workflow inventory client pagination", () => {
  it("follows wrapped workflow pages and keeps all workflows", async () => {
    const calls = [];
    const fetchImpl = vi.fn(async (url, options) => {
      calls.push({ url: String(url), method: options.method });
      if (calls.length === 1) {
        return response(
          { workflows: Array.from({ length: 100 }, (_, index) => rawWorkflow(index, `W ${index}`)) },
          {
            link:
              '<https://api.github.test/repos/acme/repo/actions/workflows?per_page=100&page=2>; rel="next"',
          },
        );
      }
      return response({ workflows: [rawWorkflow(101, "Last")] });
    });
    const client = createGitHubClient({
      token: "readonly",
      fetchImpl,
      apiBase: "https://api.github.test",
    });

    await expect(client.listWorkflowInventory("acme", "repo")).resolves.toMatchObject({
      workflows: { length: 101 },
      incomplete: false,
      unavailable: false,
    });
    expect(calls).toHaveLength(2);
    expect(calls.every((call) => call.method === "GET")).toBe(true);
  });

  it("distinguishes first-page failure from later-page partial data", async () => {
    const denied = createGitHubClient({
      token: "readonly",
      fetchImpl: async () => response({}, { ok: false, status: 403 }),
      apiBase: "https://api.github.test",
    });
    await expect(denied.listWorkflowInventory("acme", "repo")).resolves.toEqual({
      workflows: [],
      incomplete: true,
      unavailable: true,
    });

    let page = 0;
    const partial = createGitHubClient({
      token: "readonly",
      fetchImpl: async () => {
        page += 1;
        return page === 1
          ? response(
              { workflows: [rawWorkflow(1, "First")] },
              {
                link:
                  '<https://api.github.test/repos/acme/repo/actions/workflows?page=2>; rel="next"',
              },
            )
          : response({}, { ok: false, status: 500 });
      },
      apiBase: "https://api.github.test",
    });
    await expect(partial.listWorkflowInventory("acme", "repo")).resolves.toMatchObject({
      workflows: [{ id: 1 }],
      incomplete: true,
      unavailable: false,
    });
  });
});

describe("gatherWorkflowInventory", () => {
  it("groups repositories and workflows alphabetically with path tie-breaking", async () => {
    const client = clientWith({
      listWorkflowInventory: vi.fn(async (_owner, repo) => ({
        workflows:
          repo === "zeta"
            ? [rawWorkflow(3, "Build")]
            : [
                rawWorkflow(2, "Deploy", ".github/workflows/z.yml"),
                rawWorkflow(1, "Deploy", ".github/workflows/a.yml"),
              ],
        incomplete: false,
        unavailable: false,
      })),
    });

    const result = await gatherWorkflowInventory(client, [
      { fullName: "acme/zeta", visibility: "private" },
      { fullName: "Acme/alpha", visibility: "public" },
    ]);
    expect(result.incomplete).toBe(false);
    expect(result.unavailable).toBe(false);
    expect(result.groups.map((group) => group.repoFullName)).toEqual(["Acme/alpha", "acme/zeta"]);
    expect(result.groups[0].workflows.map((workflow) => workflow.path)).toEqual([
      ".github/workflows/a.yml",
      ".github/workflows/z.yml",
    ]);
  });

  it("retains partial groups while isolating first-page repository failures", async () => {
    const client = clientWith({
      listWorkflowInventory: vi.fn(async (_owner, repo) => {
        if (repo === "failed") {
          return { workflows: [], incomplete: true, unavailable: true };
        }
        return {
          workflows: [rawWorkflow(1, "Known")],
          incomplete: repo === "partial",
          unavailable: false,
        };
      }),
    });
    const result = await gatherWorkflowInventory(client, [
      { fullName: "acme/failed", visibility: "private" },
      { fullName: "acme/partial", visibility: "public" },
    ]);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0].repoFullName).toBe("acme/partial");
    expect(result).toMatchObject({ incomplete: true, unavailable: false });
  });

  it("distinguishes complete failure, authoritative empty, and mixed failed/empty", async () => {
    const repos = [
      { fullName: "acme/one", visibility: "public" },
      { fullName: "acme/two", visibility: "private" },
    ];
    const allFailed = clientWith({
      listWorkflowInventory: vi.fn().mockResolvedValue({
        workflows: [],
        incomplete: true,
        unavailable: true,
      }),
    });
    await expect(gatherWorkflowInventory(allFailed, repos)).resolves.toEqual({
      groups: [],
      incomplete: true,
      unavailable: true,
    });

    await expect(gatherWorkflowInventory(clientWith(), repos)).resolves.toEqual({
      groups: [],
      incomplete: false,
      unavailable: false,
    });

    const mixed = clientWith({
      listWorkflowInventory: vi
        .fn()
        .mockResolvedValueOnce({ workflows: [], incomplete: true, unavailable: true })
        .mockResolvedValueOnce({ workflows: [], incomplete: false, unavailable: false }),
    });
    await expect(gatherWorkflowInventory(mixed, repos)).resolves.toEqual({
      groups: [],
      incomplete: true,
      unavailable: false,
    });
  });

  describe("workflow inventory session boundaries", () => {
    it("does not paint a stale load after sign-out or a newer request", async () => {
      let resolveFirst;
      const firstInventory = new Promise((resolve) => {
        resolveFirst = resolve;
      });
      const firstClient = clientWith({
        listWorkflowInventory: vi.fn(() => firstInventory),
      });
      const secondClient = clientWith();
      const app = {
        state: { authenticated: true },
        setWorkflowsLoading: vi.fn(),
        setWorkflows: vi.fn(),
      };

      const first = loadWorkflows(app, firstClient, [{ fullName: "acme/one" }]);
      await loadWorkflows(app, secondClient, []);
      resolveFirst({
        workflows: [rawWorkflow(1, "Private")],
        incomplete: false,
        unavailable: false,
      });
      await first;

      expect(app.setWorkflows).toHaveBeenCalledTimes(1);
      expect(app.setWorkflows).toHaveBeenCalledWith(
        { groups: [], incomplete: false, unavailable: false },
        { refreshedAt: null },
      );

      let resolveSignedOut;
      const signedOutInventory = new Promise((resolve) => {
        resolveSignedOut = resolve;
      });
      const signedOutClient = clientWith({
        listWorkflowInventory: vi.fn(() => signedOutInventory),
      });
      const signedOut = loadWorkflows(app, signedOutClient, [{ fullName: "acme/one" }]);
      app.state.authenticated = false;
      app._workflowLoadGeneration += 1;
      resolveSignedOut({
        workflows: [rawWorkflow(2, "Still private")],
        incomplete: false,
        unavailable: false,
      });
      await signedOut;
      expect(app.setWorkflows).toHaveBeenCalledTimes(1);
    });
  });

  it("keeps workflows visible and propagates only genuine detail failures", async () => {
    const workflows = [
      rawWorkflow(1, "Never run"),
      rawWorkflow(2, "File unavailable"),
      rawWorkflow(3, "Run unavailable"),
      rawWorkflow(4, "Unsupported YAML"),
    ];
    const client = clientWith({
      listWorkflowInventory: vi.fn().mockResolvedValue({
        workflows,
        incomplete: false,
        unavailable: false,
      }),
      getFileContent: vi.fn(async (_owner, _repo, path) => {
        if (path.endsWith("/2.yml")) return null;
        if (path.endsWith("/4.yml")) return content("on: { push: {} }");
        return content();
      }),
      getWorkflowRunSummary: vi.fn(async (_owner, _repo, id) =>
        id === 3 ? { available: false, run: null } : { available: true, run: null },
      ),
    });
    const result = await gatherWorkflowInventory(client, [
      { fullName: "acme/repo", visibility: "private" },
    ]);
    expect(result).toMatchObject({ incomplete: true, unavailable: false });
    expect(result.groups[0].workflows).toHaveLength(4);
    const byId = Object.fromEntries(result.groups[0].workflows.map((item) => [item.id, item]));
    expect(byId[1].latestRun).toEqual({ available: true, run: null });
    expect(byId[2]).toMatchObject({ fileAvailable: false, triggersReadable: false });
    expect(byId[3].latestRun).toEqual({ available: false, run: null });
    expect(byId[4]).toMatchObject({ fileAvailable: true, triggersReadable: false });
  });

  it("returns a sign-out-safe empty state when no repositories are provided", async () => {
    const client = clientWith();
    await expect(gatherWorkflowInventory(client, [])).resolves.toEqual({
      groups: [],
      incomplete: false,
      unavailable: false,
    });
    expect(client.listWorkflowInventory).not.toHaveBeenCalled();
  });
});

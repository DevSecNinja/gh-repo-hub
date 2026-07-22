const repositories = [
  {
    name: "gh-repo-hub",
    full_name: "DevSecNinja/gh-repo-hub",
    private: true,
    archived: false,
    description: "Repository insights",
    homepage: "https://example.test",
    topics: [],
    default_branch: "main",
    license: { spdx_id: "MIT" },
  },
  {
    name: "old-repo",
    full_name: "DevSecNinja/old-repo",
    private: false,
    archived: true,
    description: "Archived project",
    homepage: null,
    topics: [],
    default_branch: "main",
    license: null,
  },
];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input);
  const path = url.pathname;
  const authorization = new Headers(init.headers).get("authorization");

  if (init.method !== "GET") return json({ message: "Method not allowed" }, 405);
  if (path === "/user") {
    return authorization === ["Bearer", "bad-token"].join(" ")
      ? json({ message: "Bad credentials" }, 401)
      : json({ login: "DevSecNinja" });
  }
  if (path === "/user/repos") return json(repositories);
  if (path.endsWith("/git/trees/main")) {
    return json({
      tree: [
        { path: "renovate.json5" },
        { path: ".github/CODEOWNERS" },
        { path: "README.md" },
        { path: ".github/workflows/config-sync.yml" },
        { path: ".github/workflows/lint.yml" },
        { path: ".github/workflows/test.yml" },
        { path: ".github/workflows/release-please.yml" },
        { path: ".github/workflows/ci-cd.yml" },
        { path: ".devcontainer/devcontainer.json" },
      ],
    });
  }
  if (path.endsWith("/contents/renovate.json5")) {
    return json({
      content: Buffer.from('{ extends: ["github>DevSecNinja/.github"] }').toString("base64"),
    });
  }
  if (path.endsWith("/contents/.devcontainer/devcontainer.json")) {
    return json({
      content: Buffer.from(
        '{ image: "ghcr.io/devsecninja/dotfiles-devcontainer@sha256:abc" }',
      ).toString("base64"),
    });
  }
  if (path.includes("/contents/")) return json({ message: "Not Found" }, 404);
  if (path.endsWith("/actions/workflows/config-sync.yml/runs")) {
    return json({ workflow_runs: [{ created_at: new Date().toISOString() }] });
  }
  if (path.endsWith("/issues")) return json([{ title: "Dependency Dashboard" }]);
  if (path.endsWith("/branches/main/protection")) return json({ required_status_checks: {} });
  if (path.endsWith("/dependabot/alerts") || path.endsWith("/secret-scanning/alerts")) {
    return json([]);
  }
  if (path.endsWith("/pulls")) {
    return json([
      {
        number: 25,
        title: "chore(deps): update dependency",
        html_url: "https://github.test/pull/25",
        created_at: "2026-07-01T00:00:00Z",
        user: { login: "renovate[bot]" },
      },
      {
        number: 26,
        title: "feat: user pull request",
        html_url: "https://github.test/pull/26",
        created_at: "2026-07-02T00:00:00Z",
        user: { login: "developer" },
      },
    ]);
  }
  return json({ message: `Unhandled test route: ${path}` }, 404);
};

import { describe, it, expect } from "vitest";
import {
  buildEvidence,
  treeToFileSet,
  parseRenovateExtends,
  parseDevcontainerImage,
  decodeContent,
} from "../assets/js/compliance/evidence.js";

// FR-210: raw GitHub reads → engine evidence mapping (pure, fixtures).

describe("treeToFileSet", () => {
  it("flattens a recursive Git tree into a set of paths", () => {
    const tree = {
      tree: [
        { path: "README.md", type: "blob" },
        { path: ".github/workflows/ci-cd.yml", type: "blob" },
        { path: "src", type: "tree" },
      ],
    };
    const files = treeToFileSet(tree);
    expect(files.has("README.md")).toBe(true);
    expect(files.has(".github/workflows/ci-cd.yml")).toBe(true);
  });

  it("returns an empty set for malformed input", () => {
    expect(treeToFileSet(null).size).toBe(0);
    expect(treeToFileSet({}).size).toBe(0);
  });
});

describe("parseRenovateExtends", () => {
  it("parses json5 with comments and returns the extends array", () => {
    const text = `{
      // shared config
      extends: ["github>DevSecNinja/.github"],
    }`;
    expect(parseRenovateExtends(text)).toEqual(["github>DevSecNinja/.github"]);
  });

  it("coerces a string extends to an array and tolerates bad input", () => {
    expect(parseRenovateExtends('{"extends": "config:base"}')).toEqual(["config:base"]);
    expect(parseRenovateExtends("not json")).toEqual([]);
    expect(parseRenovateExtends(null)).toEqual([]);
  });
});

describe("parseDevcontainerImage", () => {
  it("extracts a pinned image", () => {
    const text = '{ "image": "ghcr.io/devsecninja/dotfiles-devcontainer@sha256:abc" }';
    expect(parseDevcontainerImage(text)).toBe("ghcr.io/devsecninja/dotfiles-devcontainer@sha256:abc");
  });

  it("returns null when there is no image (e.g. a Dockerfile build)", () => {
    expect(parseDevcontainerImage('{ "build": { "dockerfile": "Dockerfile" } }')).toBeNull();
    expect(parseDevcontainerImage("garbage")).toBeNull();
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

describe("buildEvidence", () => {
  it("assembles the full evidence object from raw reads", () => {
    const evidence = buildEvidence({
      tree: { tree: [{ path: "renovate.json5" }, { path: ".github/CODEOWNERS" }] },
      renovateConfigText: '{ extends: ["github>DevSecNinja/.github"] }',
      devcontainerText: '{ "image": "ghcr.io/devsecninja/dotfiles-devcontainer@sha256:x" }',
      configSyncLatestRunAt: "2026-07-05T00:00:00Z",
      hasDependencyDashboard: true,
      branchProtected: true,
      openSecurityAlertCount: 0,
    });
    expect(evidence.files.has("renovate.json5")).toBe(true);
    expect(evidence.renovateExtends).toEqual(["github>DevSecNinja/.github"]);
    expect(evidence.devcontainerImage).toContain("dotfiles-devcontainer");
    expect(evidence.hasDependencyDashboard).toBe(true);
    expect(evidence.branchProtected).toBe(true);
    expect(evidence.openSecurityAlertCount).toBe(0);
  });

  it("resolves auth-gated signals to null when omitted (insufficient access)", () => {
    const evidence = buildEvidence({ tree: { tree: [] } });
    expect(evidence.branchProtected).toBeNull();
    expect(evidence.openSecurityAlertCount).toBeNull();
    expect(evidence.configSyncLatestRunAt).toBeNull();
    expect(evidence.hasDependencyDashboard).toBe(false);
  });
});

import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);

async function source(path) {
  return readFile(new URL(path, root), "utf8");
}

describe("service worker", () => {
  it("precaches every asset needed for the initial render", async () => {
    const [worker, html, main] = await Promise.all([
      source("service-worker.js"),
      source("index.html"),
      source("assets/js/main.js"),
    ]);

    const startupAssets = [
      ...[...html.matchAll(/(?:href|src)="\.\/([^"]+\.(?:css|js))"/g)].map(
        (match) => `./${match[1]}`,
      ),
      ...[...main.matchAll(/from "\.\/([^"]+\.js)"/g)].map(
        (match) => `./assets/js/${match[1]}`,
      ),
    ];

    for (const asset of startupAssets) {
      expect(worker, `${asset} should be available offline`).toContain(`"${asset}"`);
    }
  });

  it("requires the complete app shell before activating", async () => {
    const worker = await source("service-worker.js");
    expect(worker).toContain("cache.addAll(");
    expect(worker).not.toContain("best-effort precache");
  });

  it("registers before snapshot and authenticated requests complete", async () => {
    const main = await source("assets/js/main.js");
    expect(main.indexOf("registerServiceWorker();")).toBeLessThan(
      main.indexOf("await loadSnapshot()"),
    );
  });

  it("updates without reloading the current page", async () => {
    const main = await source("assets/js/main.js");
    expect(main).not.toContain("window.location.reload()");
    expect(main).not.toContain("reg.update");
  });
});

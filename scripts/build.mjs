// Assemble the deployable static site into dist/ and stamp the service-worker
// build id. Run after `npm run snapshot`. Keeps node_modules, specs, and tooling
// out of the deployed artifact.
import { cp, mkdir, rm, readFile, writeFile, access } from "node:fs/promises";

const DIST = "dist";

const STATIC_ITEMS = [
  "index.html",
  "manifest.webmanifest",
  "service-worker.js",
  "assets",
];

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  for (const item of STATIC_ITEMS) {
    await cp(item, `${DIST}/${item}`, { recursive: true });
  }

  if (await exists("data/snapshot.json")) {
    await mkdir(`${DIST}/data`, { recursive: true });
    await cp("data/snapshot.json", `${DIST}/data/snapshot.json`);
  } else {
    throw new Error("data/snapshot.json is missing — run `npm run snapshot` first.");
  }

  const buildId = (process.env.GITHUB_SHA || Date.now().toString(36)).slice(0, 12);
  const swPath = `${DIST}/service-worker.js`;
  const sw = await readFile(swPath, "utf8");
  await writeFile(swPath, sw.replaceAll("__BUILD_ID__", buildId));

  console.log(`Built ${DIST}/ (build id ${buildId})`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});

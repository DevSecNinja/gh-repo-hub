// Build data/snapshot.json for the public showcase.
//
// Fetches the owner's PUBLIC, non-archived repositories from the GitHub API and
// writes a snapshot validated against data/snapshot.schema.json. Runs in CI (with
// the workflow GITHUB_TOKEN) or locally (optionally with GITHUB_TOKEN to raise
// rate limits). Read-only: no write requests are ever made.
import { writeFile, readFile, mkdir } from "node:fs/promises";
import Ajv from "ajv";
import { buildSnapshot } from "./snapshot-transform.mjs";

const OWNER = process.env.REPO_OWNER || "DevSecNinja";
const TOKEN = process.env.GITHUB_TOKEN || "";
const API = "https://api.github.com";
const OUTPUT = new URL("../data/snapshot.json", import.meta.url);
const SCHEMA = new URL("../data/snapshot.schema.json", import.meta.url);

function headers() {
  const h = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "gh-repo-hub-snapshot",
  };
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`;
  return h;
}

async function ghGet(path) {
  const res = await fetch(`${API}${path}`, { headers: headers() });
  if (!res.ok) {
    throw new Error(`GitHub API ${path} -> ${res.status} ${res.statusText}`);
  }
  return res.json();
}

async function listPublicRepos(owner) {
  const repos = [];
  for (let page = 1; page <= 20; page += 1) {
    const batch = await ghGet(
      `/users/${owner}/repos?type=owner&per_page=100&page=${page}&sort=pushed`,
    );
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  return repos;
}

async function main() {
  console.log(`Building snapshot for owner "${OWNER}"...`);
  const [raw, profile] = await Promise.all([
    listPublicRepos(OWNER),
    ghGet(`/users/${OWNER}`).catch(() => null),
  ]);

  const active = raw.filter(
    (r) => r && r.archived === false && (r.visibility === "public" || r.private === false),
  );

  const snapshot = buildSnapshot(active, profile, new Date());

  const schema = JSON.parse(await readFile(SCHEMA, "utf8"));
  const validate = new Ajv({ allErrors: true, strict: false, logger: false }).compile(schema);
  if (!validate(snapshot)) {
    console.error("Snapshot failed schema validation:", validate.errors);
    process.exit(1);
  }

  await mkdir(new URL("../data/", import.meta.url), { recursive: true });
  await writeFile(OUTPUT, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(`Wrote ${snapshot.repositories.length} repositories to data/snapshot.json`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});

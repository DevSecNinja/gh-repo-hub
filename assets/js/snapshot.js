/**
 * Loads the prebuilt public snapshot that powers the showcase.
 *
 * The snapshot is generated in CI by scripts/generate-snapshot.mjs and contains
 * only public, non-archived repositories (see contracts/snapshot.schema.json).
 *
 * @param {string} [url] Location of the snapshot JSON.
 * @returns {Promise<{ generatedAt: string, repositories: object[] }>}
 * @throws {Error} If the snapshot cannot be fetched or is malformed.
 */
export async function loadSnapshot(url = "./data/snapshot.json") {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`Snapshot request failed (${response.status})`);
  }

  const data = await response.json();
  if (!data || typeof data !== "object" || !Array.isArray(data.repositories)) {
    throw new Error("Snapshot is malformed: missing repositories array");
  }

  return {
    generatedAt: typeof data.generatedAt === "string" ? data.generatedAt : null,
    profile: data.profile ?? null,
    repositories: data.repositories,
  };
}

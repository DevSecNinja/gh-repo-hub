// Client-side authenticated-session store (data-model.md: AuthenticatedSession).
//
// Holds the user-supplied, fine-grained, READ-ONLY Personal Access Token in
// localStorage so it persists across reloads and browser restarts until the user
// signs out or the token expires / is revoked GitHub-side (contracts/pat-auth.md).
// A fine-grained PAT carries its own GitHub-side expiry, so this store does NOT
// track a separate expiresAt — callers treat a GitHub 401 as "re-enter token".
// This module is READ-ONLY: it only stores / loads / clears the token and signals
// sign-out so callers can drop in-memory private state (FR-203/FR-210).

const STORAGE_KEY = "repo-hub:session";

const signOutListeners = new Set();

/** Safe accessor for localStorage (unavailable in some privacy modes / SSR). */
function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Persist the session token + validated login.
 * @param {{ token: string, userLogin?: string }} session
 */
export function saveSession(session) {
  const store = storage();
  if (!store) return;
  const record = {
    token: session.token,
    userLogin: session.userLogin || null,
  };
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    /* storage full / unavailable — treat as unauthenticated */
  }
}

/** Load the stored session record, or null. */
export function loadSession() {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.token !== "string" || parsed.token === "") return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Return the stored session if a token is present; otherwise null. */
export function getSession() {
  return loadSession();
}

/** Derived `authenticated`: true when a token is present. */
export function isAuthenticated() {
  return getSession() !== null;
}

/**
 * Sign out: clear localStorage and signal listeners to drop in-memory private
 * state (FR-203/FR-210).
 */
export function clearSession() {
  const store = storage();
  try {
    store?.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  for (const listener of signOutListeners) {
    try {
      listener();
    } catch {
      /* a listener error must not block sign-out */
    }
  }
}

/**
 * Subscribe to sign-out (drop in-memory private state). Returns an unsubscribe.
 * @param {() => void} listener
 */
export function onSignOut(listener) {
  signOutListeners.add(listener);
  return () => signOutListeners.delete(listener);
}

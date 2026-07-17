import { loadSnapshot } from "./snapshot.js";
import { sortRepos, filterRepos, filterByHiddenTags } from "./filter-sort.js";
import { renderProfile } from "./ui/profile.js";
import { renderControls } from "./ui/controls.js";
import { renderShowcase } from "./ui/showcase.js";
import { collectDeviations, renderDeviations, renderDeviationControls, filterDeviations, sortDeviationGroups } from "./ui/deviations.js";
import { renderErrorState } from "./ui/states.js";
import { renderFooter } from "./ui/footer.js";
import { renderViewToggle } from "./ui/view-toggle.js";
import { initHeaderCollapse } from "./ui/header-scroll.js";

// Replaced at deploy time: `<12-char-sha>-<YYYYMMDDHHmmss>`.
const BUILD_ID = "__BUILD_ID__";
const VIEW_KEY = "repo-hub:view";

function loadView() {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "cards";
  } catch {
    return "cards";
  }
}

function saveView(view) {
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    /* storage unavailable (e.g. private mode) — ignore */
  }
}

async function main() {
  const els = {
    profile: document.getElementById("profile"),
    controls: document.getElementById("controls"),
    grid: document.getElementById("repo-grid"),
    count: document.getElementById("result-count"),
    footer: document.getElementById("build-footer"),
    viewToggle: document.getElementById("view-toggle"),
    authControls: document.getElementById("auth-controls"),
    viewNav: document.getElementById("view-nav"),
    projectsSection: document.getElementById("projects-section"),
    renovateSection: document.getElementById("renovate-section"),
    renovateCenter: document.getElementById("renovate-center"),
    deviationsSection: document.getElementById("deviations-section"),
    deviationsControls: document.getElementById("deviations-controls"),
    deviationsCenter: document.getElementById("deviations-center"),
    deviationsRefresh: document.getElementById("deviations-refresh"),
    projectsRefresh: document.getElementById("projects-refresh"),
    renovateRefresh: document.getElementById("renovate-refresh"),
    syncStatus: document.getElementById("sync-status"),
  };

  if (els.footer) els.footer.innerHTML = renderFooter(BUILD_ID);

  // Auth-aware view state. `publicRepos` is the prebuilt snapshot (never
  // persisted private data); `privateRepos` and everything derived from the
  // authenticated session live in memory ONLY and are dropped on sign-out or
  // expiry (two-tier model, FR-202/FR-203/FR-210).
  const state = {
    publicRepos: [],
    privateRepos: [],
    authenticated: false,
    ownerLogin: "",
    currentSort: "name",
    currentQuery: "",
    currentView: loadView(),
    complianceByFullName: {},
    complianceStatusByFullName: {},
    hiddenTags: new Set(["archived"]),
    deviationsQuery: "",
    deviationsSort: "severity",
  };

  // Extension point wired by User Story 1 (auth). Signed out this is a no-op
  // and the view stays the Phase 1 public showcase.
  let onAuthenticate = null;

  function applyView() {
    els.grid.classList.toggle("repo-grid--list", state.currentView === "list");
    if (els.viewToggle) els.viewToggle.innerHTML = renderViewToggle(state.currentView);
  }

  els.viewToggle?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-view]");
    if (!btn) return;
    state.currentView = btn.dataset.view === "list" ? "list" : "cards";
    saveView(state.currentView);
    applyView();
  });

  applyView();

  initHeaderCollapse(document.querySelector(".site-header"));

  // The set of repositories currently visible: public-only when signed out,
  // public + the signed-in user's own private repos when authenticated.
  function visibleRepos() {
    return state.authenticated
      ? [...state.publicRepos, ...state.privateRepos]
      : state.publicRepos;
  }

  function renderProjects() {
    const repos = filterByHiddenTags(
      filterRepos(sortRepos(visibleRepos(), state.currentSort), state.currentQuery),
      state.hiddenTags,
      state.complianceStatusByFullName,
    );
    const badgeFor = state.authenticated
      ? (repo) => state.complianceByFullName[repo.fullName] || null
      : null;
    renderShowcase(els.grid, els.count, repos, state.currentQuery, { badgeFor });
  }

  function renderDeviationsView() {
    if (!els.deviationsCenter) return;
    let groups = state.authenticated
      ? collectDeviations(visibleRepos(), state.complianceByFullName, state.ownerLogin)
      : [];
    groups = sortDeviationGroups(
      filterDeviations(groups, state.deviationsQuery),
      state.deviationsSort,
    );
    els.deviationsCenter.innerHTML = renderDeviations(groups, {
      authenticated: state.authenticated,
    });
  }

  // Re-render the current view for the current auth state. Called on first
  // paint and on every sign-in / sign-out / expiry transition.
  function rerender() {
    renderProjects();
    renderDeviationsView();
  }

  function showSection(section) {
    const isRenovate = section === "renovate";
    const isDeviations = section === "deviations";
    const isProjects = !isRenovate && !isDeviations;
    if (els.projectsSection) els.projectsSection.hidden = !isProjects;
    if (els.deviationsSection) els.deviationsSection.hidden = !isDeviations;
    if (els.renovateSection) els.renovateSection.hidden = !isRenovate;
    if (isDeviations) renderDeviationsView();
    els.viewNav?.querySelectorAll("[data-section]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.section === section));
    });
  }

  els.viewNav?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-section]");
    if (!btn) return;
    showSection(btn.dataset.section);
  });

  // Minimal app surface so auth/UI modules (US1+) can drive re-renders and hand
  // private data in/out without persisting it.
  const app = {
    els,
    state,
    rerender,
    showSection,
    setAuthenticated(authenticated) {
      state.authenticated = authenticated;
      if (!authenticated) {
        // Drop all in-memory private state on sign-out/expiry (FR-203/FR-210).
        state.privateRepos = [];
        state.complianceByFullName = {};
        state.complianceStatusByFullName = {};
        if (els.renovateCenter) els.renovateCenter.innerHTML = "";
        if (els.deviationsCenter) els.deviationsCenter.innerHTML = "";
        showSection("projects");
      }
      if (els.viewNav) els.viewNav.hidden = !authenticated;
      rerender();
    },
    setPrivateRepos(repos) {
      state.privateRepos = Array.isArray(repos) ? repos : [];
      rerender();
    },
    setComplianceBadges(map, statusMap) {
      state.complianceByFullName = map && typeof map === "object" ? map : {};
      state.complianceStatusByFullName =
        statusMap && typeof statusMap === "object" ? statusMap : {};
      rerender();
    },
    renderRenovate(html) {
      if (els.renovateCenter) els.renovateCenter.innerHTML = html || "";
    },
    setStatus(text) {
      if (els.syncStatus) els.syncStatus.textContent = text || "";
    },
    registerAuthenticateHandler(fn) {
      onAuthenticate = fn;
    },
    runAuthenticate() {
      return onAuthenticate?.(app);
    },
  };

  // Refresh handlers (US2). `reloadAuthenticated` / `reloadRenovate` are
  // registered by the auth module when a valid session exists; signed out they
  // stay undefined and only the public snapshot is refreshed.
  function nowLabel() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  async function withBusy(button, fn) {
    if (button) button.disabled = true;
    try {
      await fn();
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function refreshProjects() {
    await withBusy(els.projectsRefresh, async () => {
      app.setStatus("Refreshing projects…");
      try {
        const snapshot = await loadSnapshot();
        state.publicRepos = snapshot.repositories || [];
        rerender();
        if (state.authenticated && typeof app.reloadAuthenticated === "function") {
          await app.reloadAuthenticated();
        }
        app.setStatus(`Projects updated · ${nowLabel()}`);
      } catch (error) {
        console.warn("Failed to refresh projects:", error);
        app.setStatus("Couldn't refresh projects. Please try again.");
      }
    });
  }

  async function refreshRenovate() {
    if (!state.authenticated || typeof app.reloadRenovate !== "function") {
      app.setStatus("Sign in to load Renovate PRs.");
      return;
    }
    await withBusy(els.renovateRefresh, async () => {
      app.setStatus("Refreshing Renovate PRs…");
      try {
        await app.reloadRenovate();
        app.setStatus(`Renovate PRs updated · ${nowLabel()}`);
      } catch (error) {
        console.warn("Failed to refresh Renovate PRs:", error);
        app.setStatus("Couldn't refresh Renovate PRs. Please try again.");
      }
    });
  }

  els.projectsRefresh?.addEventListener("click", refreshProjects);
  els.deviationsRefresh?.addEventListener("click", refreshProjects);
  els.renovateRefresh?.addEventListener("click", refreshRenovate);

  try {
    const snapshot = await loadSnapshot();
    state.publicRepos = snapshot.repositories || [];
    state.ownerLogin = snapshot.profile?.login || "";

    if (els.profile) els.profile.innerHTML = renderProfile(snapshot.profile);
    // The sign-in control lives inside the rendered profile (under the @handle),
    // so grab it after the profile paint — before initAuth() runs below.
    els.authControls = document.getElementById("auth-controls");
    if (els.controls) els.controls.innerHTML = renderControls(state.currentSort, state.hiddenTags);

    const searchInput = document.getElementById("search-input");
    const sortSelect = document.getElementById("sort-select");
    const form = els.controls?.querySelector("form");
    form?.addEventListener("submit", (e) => e.preventDefault());

    searchInput?.addEventListener("input", (e) => {
      state.currentQuery = e.target.value;
      renderProjects();
    });
    sortSelect?.addEventListener("change", (e) => {
      state.currentSort = e.target.value;
      renderProjects();
    });

    // Deviations tab search + sort, mirroring the Projects controls.
    if (els.deviationsControls) {
      els.deviationsControls.innerHTML = renderDeviationControls(state.deviationsSort);
      els.deviationsControls
        .querySelector("form")
        ?.addEventListener("submit", (e) => e.preventDefault());
      document.getElementById("deviations-search")?.addEventListener("input", (e) => {
        state.deviationsQuery = e.target.value;
        renderDeviationsView();
      });
      document.getElementById("deviations-sort")?.addEventListener("change", (e) => {
        state.deviationsSort = e.target.value;
        renderDeviationsView();
      });
    }

    // "Hide by tag" dropdown: each checked tag hides matching repos. The summary
    // text reflects how many tags are active.
    const hideText = document.getElementById("hide-tags-text");
    els.controls?.querySelectorAll("[data-hide-tag]").forEach((box) => {
      box.addEventListener("change", (e) => {
        const tag = e.target.dataset.hideTag;
        if (e.target.checked) state.hiddenTags.add(tag);
        else state.hiddenTags.delete(tag);
        if (hideText) {
          const n = state.hiddenTags.size;
          hideText.textContent = n === 0 ? "None hidden" : `${n} hidden`;
        }
        renderProjects();
      });
    });

    rerender();

    // Wire authenticated features (US1+). Kept in a dynamic import so the
    // public-first first paint above is never blocked by auth code.
    try {
      const { initAuth } = await import("./auth/init.js");
      await initAuth(app);
    } catch (error) {
      console.warn("Auth features unavailable:", error);
    }
  } catch (error) {
    els.grid.innerHTML = renderErrorState();
    console.error("Failed to load snapshot:", error);
  }

  registerServiceWorker();
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  const register = () => {
    navigator.serviceWorker
      .register(`./service-worker.js?v=${BUILD_ID}`, { updateViaCache: "none" })
      .then((reg) => {
        // Reload once a new service worker takes control (new deploy).
        let refreshing = false;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (refreshing) return;
          refreshing = true;
          window.location.reload();
        });
        reg.update?.();
      })
      .catch((error) => console.warn("Service worker registration failed:", error));
  };

  // `registerServiceWorker()` runs after awaiting the snapshot, by which point
  // the window `load` event has usually already fired. Register immediately in
  // that case; otherwise wait for load so we don't contend with page startup.
  if (document.readyState === "complete") {
    register();
  } else {
    window.addEventListener("load", register, { once: true });
  }
}

main();

import { loadSnapshot } from "./snapshot.js";
import { sortRepos, filterRepos } from "./filter-sort.js";
import { renderProfile } from "./ui/profile.js";
import { renderControls } from "./ui/controls.js";
import { renderShowcase } from "./ui/showcase.js";
import { renderErrorState } from "./ui/states.js";
import { renderFooter } from "./ui/footer.js";
import { renderViewToggle } from "./ui/view-toggle.js";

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
  const profileEl = document.getElementById("profile");
  const controlsEl = document.getElementById("controls");
  const gridEl = document.getElementById("repo-grid");
  const countEl = document.getElementById("result-count");
  const footerEl = document.getElementById("build-footer");
  const viewToggleEl = document.getElementById("view-toggle");

  if (footerEl) footerEl.innerHTML = renderFooter(BUILD_ID);

  let allRepos = [];
  let currentSort = "name";
  let currentQuery = "";
  let currentView = loadView();

  function applyView() {
    gridEl.classList.toggle("repo-grid--list", currentView === "list");
    if (viewToggleEl) viewToggleEl.innerHTML = renderViewToggle(currentView);
  }

  viewToggleEl?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-view]");
    if (!btn) return;
    currentView = btn.dataset.view === "list" ? "list" : "cards";
    saveView(currentView);
    applyView();
  });

  applyView();

  function update() {
    const repos = filterRepos(sortRepos(allRepos, currentSort), currentQuery);
    renderShowcase(gridEl, countEl, repos, currentQuery);
  }

  try {
    const snapshot = await loadSnapshot();
    allRepos = snapshot.repositories || [];

    if (profileEl) profileEl.innerHTML = renderProfile(snapshot.profile);
    if (controlsEl) controlsEl.innerHTML = renderControls(currentSort);

    const searchInput = document.getElementById("search-input");
    const sortSelect = document.getElementById("sort-select");
    const form = controlsEl?.querySelector("form");
    form?.addEventListener("submit", (e) => e.preventDefault());

    searchInput?.addEventListener("input", (e) => {
      currentQuery = e.target.value;
      update();
    });
    sortSelect?.addEventListener("change", (e) => {
      currentSort = e.target.value;
      update();
    });

    update();
  } catch (error) {
    gridEl.innerHTML = renderErrorState();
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

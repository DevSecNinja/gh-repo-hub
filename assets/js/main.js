import { loadSnapshot } from "./snapshot.js";
import { sortRepos, filterRepos } from "./filter-sort.js";
import { renderProfile } from "./ui/profile.js";
import { renderControls } from "./ui/controls.js";
import { renderShowcase } from "./ui/showcase.js";
import { renderErrorState } from "./ui/states.js";
import { renderFooter } from "./ui/footer.js";

// Replaced at deploy time: `<12-char-sha>-<YYYYMMDDHHmmss>`.
const BUILD_ID = "__BUILD_ID__";

async function main() {
  const profileEl = document.getElementById("profile");
  const controlsEl = document.getElementById("controls");
  const gridEl = document.getElementById("repo-grid");
  const countEl = document.getElementById("result-count");
  const footerEl = document.getElementById("build-footer");

  if (footerEl) footerEl.innerHTML = renderFooter(BUILD_ID);

  let allRepos = [];
  let currentSort = "name";
  let currentQuery = "";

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
  window.addEventListener("load", () => {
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
  });
}

main();

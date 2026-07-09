import { loadSnapshot } from "./snapshot.js";
import { renderShowcase } from "./ui/showcase.js";
import { renderErrorState } from "./ui/states.js";

async function main() {
  const gridEl = document.getElementById("repo-grid");
  const metaEl = document.getElementById("snapshot-meta");

  try {
    const snapshot = await loadSnapshot();
    renderShowcase({ gridEl, metaEl }, snapshot);
  } catch (error) {
    if (metaEl) metaEl.textContent = "";
    gridEl.innerHTML = renderErrorState();
    console.error("Failed to load snapshot:", error);
  }

  registerServiceWorker();
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch((error) => {
        console.warn("Service worker registration failed:", error);
      });
    });
  }
}

main();

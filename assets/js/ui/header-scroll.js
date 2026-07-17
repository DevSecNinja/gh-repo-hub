/**
 * Collapse the site header on mobile when the user scrolls down.
 *
 * Adds `.site-header--collapsed` to `headerEl` once `window.scrollY`
 * exceeds `threshold`, and removes it when the user scrolls back near
 * the top.  The visual change is gated behind a CSS media query
 * (`max-width: 640px`) so desktop layouts are unaffected.
 *
 * @param {HTMLElement|null} headerEl  The `<header>` element to collapse.
 * @param {number} [threshold=60]      Scroll distance (px) before collapsing.
 */
export function initHeaderCollapse(headerEl, threshold = 60) {
  if (!headerEl) return;

  let ticking = false;

  function update() {
    if (window.scrollY > threshold) {
      headerEl.classList.add("site-header--collapsed");
    } else {
      headerEl.classList.remove("site-header--collapsed");
    }
    ticking = false;
  }

  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        requestAnimationFrame(update);
        ticking = true;
      }
    },
    { passive: true },
  );
}

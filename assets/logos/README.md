# Logo concepts

Six logo directions for **Projects of Jean-Paul van Ravensberg**, generated as
standalone SVG — three ideas each from two models.

Open [`index.html`](./index.html) in a browser for a side-by-side gallery that
previews every mark on dark and light backgrounds, plus a 32×32 favicon size.

## GPT-5.5

| File                                                                         | Concept             | Idea                                                 |
| ---------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------- |
| [`gpt-5.5/01-jp-circuit-monogram.svg`](./gpt-5.5/01-jp-circuit-monogram.svg) | JP Circuit Monogram | Geometric JP monogram in blue + white.               |
| [`gpt-5.5/02-zero-trust-shield.svg`](./gpt-5.5/02-zero-trust-shield.svg)     | Zero-Trust Shield   | Security shield containing an automation node graph. |
| [`gpt-5.5/03-project-cube.svg`](./gpt-5.5/03-project-cube.svg)               | Project Cube        | Isometric cube built from project layers.            |

## Opus 4.8

| File                                                                     | Concept          | Idea                                                      |
| ------------------------------------------------------------------------ | ---------------- | --------------------------------------------------------- |
| [`opus-4.8/01-monogram-jp.svg`](./opus-4.8/01-monogram-jp.svg)           | Monogram JP      | Signature JP on a gradient squircle tile.                 |
| [`opus-4.8/02-verified-shield.svg`](./opus-4.8/02-verified-shield.svg)   | Verified Shield  | Shield with a checkmark whose vertices are network nodes. |
| [`opus-4.8/03-stacked-projects.svg`](./opus-4.8/03-stacked-projects.svg) | Stacked Projects | Receding rounded cards with a `</>` glyph.                |

## Notes

- All marks use `viewBox="0 0 512 512"`, carry their own rounded backing tile so
  they read on any surface, and lean on the GitHub-dark palette (`#0d1117`) with
  the `#2f81f7` / `#0a84ff` accent blue.
- Every SVG is self-contained (no external refs, no scripts), so it stays within
  the app's strict CSP and can be dropped in as a favicon / app icon.
- Once a direction is chosen, we can wire it as the favicon, populate the PWA
  manifest `icons`, and render a PNG for the Open Graph / social image.

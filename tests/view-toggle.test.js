import { describe, it, expect } from "vitest";
import { renderViewToggle, VIEWS } from "../assets/js/ui/view-toggle.js";

describe("renderViewToggle", () => {
  it("marks the current view as pressed", () => {
    const cards = renderViewToggle("cards");
    expect(cards).toContain('data-view="cards" aria-pressed="true"');
    expect(cards).toContain('data-view="list" aria-pressed="false"');

    const list = renderViewToggle("list");
    expect(list).toContain('data-view="list" aria-pressed="true"');
    expect(list).toContain('data-view="cards" aria-pressed="false"');
  });

  it("gives each button an accessible name", () => {
    const html = renderViewToggle("cards");
    expect(html).toContain("Cards view");
    expect(html).toContain("List view");
  });

  it("exposes the valid views", () => {
    expect(VIEWS).toEqual(["cards", "list"]);
  });
});

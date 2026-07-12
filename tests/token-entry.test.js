// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { renderTokenEntry } from "../assets/js/ui/token-entry.js";

// FR-201: the PAT entry form. Pure render — validation/submit is wired by init.js.

describe("renderTokenEntry", () => {
  it("renders a labelled password input and a submit button", () => {
    document.body.innerHTML = renderTokenEntry();
    const input = document.getElementById("pat-input");
    expect(input).toBeTruthy();
    expect(input.getAttribute("type")).toBe("password");
    expect(document.querySelector('label[for="pat-input"]')).toBeTruthy();
    expect(document.querySelector('[data-token-entry]')).toBeTruthy();
    expect(document.querySelector('button[type="submit"]')).toBeTruthy();
  });

  it("links to the fine-grained token creation page", () => {
    document.body.innerHTML = renderTokenEntry();
    const link = document.querySelector(".token-entry__hint a");
    expect(link.getAttribute("href")).toContain("settings/personal-access-tokens");
  });

  it("shows a status/error message when provided", () => {
    document.body.innerHTML = renderTokenEntry({ message: "That token was rejected." });
    const msg = document.querySelector(".token-entry__msg");
    expect(msg).toBeTruthy();
    expect(msg.getAttribute("role")).toBe("alert");
    expect(msg.textContent).toContain("rejected");
  });

  it("disables inputs while busy", () => {
    document.body.innerHTML = renderTokenEntry({ busy: true });
    expect(document.getElementById("pat-input").disabled).toBe(true);
    expect(document.querySelector('button[type="submit"]').disabled).toBe(true);
  });

  it("does not embed any token value in the markup", () => {
    // The form starts empty — no token is ever pre-filled or leaked into HTML.
    const html = renderTokenEntry();
    expect(html).not.toContain("value=");
  });
});

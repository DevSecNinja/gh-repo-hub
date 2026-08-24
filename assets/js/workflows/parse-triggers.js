const EMPTY_RESULT = Object.freeze({
  triggers: [],
  schedules: [],
  readable: false,
});

function unreadable() {
  return {
    triggers: [...EMPTY_RESULT.triggers],
    schedules: [...EMPTY_RESULT.schedules],
    readable: false,
  };
}

function unquote(value) {
  const text = value.trim();
  if (
    text.length >= 2 &&
    ((text.startsWith('"') && text.endsWith('"')) ||
      (text.startsWith("'") && text.endsWith("'")))
  ) {
    return text.slice(1, -1);
  }
  return text;
}

function cleanInlineValue(value) {
  const trimmed = value.trim();
  if (trimmed.startsWith("#")) return "";
  return trimmed.replace(/\s+#.*$/, "").trim();
}

function validTrigger(value) {
  return /^[A-Za-z0-9_-]+$/.test(value);
}

/**
 * Best-effort scanner for the common GitHub Actions `on:` YAML shapes.
 * Unsupported structures return an explicit unreadable result rather than a
 * partial guess.
 */
export function parseWorkflowTriggers(yamlText) {
  if (typeof yamlText !== "string" || yamlText.trim() === "") return unreadable();

  try {
    const lines = yamlText.replaceAll("\r\n", "\n").split("\n");
    if (lines.some((line) => /^\s*(?:---|\.\.\.)\s*$/.test(line))) return unreadable();

    let onIndex = -1;
    let inline = "";

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      if (line.includes("\t")) continue;
      const match = line.match(/^on\s*:\s*(.*?)\s*$/);
      if (!match) continue;
      onIndex = index;
      inline = cleanInlineValue(match[1]);
      break;
    }

    if (onIndex < 0) return unreadable();

    if (inline !== "") {
      if (
        inline.startsWith("{") ||
        inline.startsWith("&") ||
        inline.startsWith("*") ||
        inline.includes("=>")
      ) {
        return unreadable();
      }

      if (inline.startsWith("[")) {
        if (!inline.endsWith("]")) return unreadable();
        const body = inline.slice(1, -1).trim();
        if (body === "") return { triggers: [], schedules: [], readable: true };
        const triggers = body.split(",").map((item) => unquote(item));
        if (triggers.some((trigger) => !validTrigger(trigger))) return unreadable();
        return { triggers, schedules: [], readable: true };
      }

      const trigger = unquote(inline);
      if (!validTrigger(trigger)) return unreadable();
      return { triggers: [trigger], schedules: [], readable: true };
    }

    const triggers = [];
    const schedules = [];
    let triggerIndent = null;
    let currentTrigger = null;

    for (let index = onIndex + 1; index < lines.length; index += 1) {
      const raw = lines[index];
      if (raw.includes("\t")) return unreadable();
      if (/^\s*(?:#.*)?$/.test(raw)) continue;

      const indent = raw.match(/^ */)[0].length;
      if (indent === 0) break;
      const trimmed = raw.trim();
      if (/(?:^|\s)[&*][A-Za-z0-9_-]+/.test(trimmed)) return unreadable();

      const keyMatch = trimmed.match(/^([A-Za-z0-9_-]+)\s*:\s*(?:#.*)?$/);
      if (triggerIndent === null) {
        if (!keyMatch || trimmed.startsWith("-")) return unreadable();
        triggerIndent = indent;
      }

      if (indent < triggerIndent) return unreadable();
      if (indent === triggerIndent) {
        if (!keyMatch) return unreadable();
        currentTrigger = keyMatch[1];
        triggers.push(currentTrigger);
        continue;
      }

      if (currentTrigger === "schedule") {
        const cronMatch = trimmed.match(/^-\s*cron\s*:\s*(.+?)\s*(?:#.*)?$/);
        if (cronMatch) {
          const expression = unquote(cronMatch[1]);
          if (expression !== "") schedules.push(expression);
        }
      }
    }

    return { triggers, schedules, readable: true };
  } catch {
    return unreadable();
  }
}

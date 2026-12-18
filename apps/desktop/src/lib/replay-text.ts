export const mask = (value: string) => value.replace(/\S/g, "*");

// Match rendered counts, sizes and times against app-owned format strings.
// Don't treat e.g. {{vaultName}} as a counter even if a vault is named "123".
const metric =
  /{{(?:amount|capacity|completed|count|current|days|daysLeft|duration|fileCount|files|folders|formatted|number|percent|percentage|photos|price|remaining|savings|shown|size|storage|time|total|trialDays|trialEndsIn|trialStorage|used)}}/g;
const clock = /\b\d{1,2}:\d{2}(?::\d{2})?(?:\s[AP]M)?/g;
const quantity =
  /(?:in )?\$?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?(?:%| [kMGTPE]?B| (?:second|minute|hour|day|week|month|year)s?(?: ago)?)?|\b(?:yesterday|today|tomorrow|now)\b/g;

// rrweb masks marked values at the DOM, even when a file is named "Home".
// Only allow app copy through the final filter, including for mutations
// which carry a text node ID but no parent, class or other DOM context.
export function createReplayTextFilter(resources: Record<string, object>) {
  const indexed = new WeakSet<object>();
  const labels = new Set(["BlinkDisk", "Kopia", "·", "—", "…", "#", "# ·"]);

  function index(entry: unknown) {
    if (typeof entry === "string") {
      // Trans renders separate text nodes around embedded components.
      for (const part of entry.split(/<\/?\w+\s*\/?>/)) {
        const label = part.trim().replace(metric, "#");
        if (!label.includes("{{")) labels.add(label);
      }
    } else if (entry && typeof entry === "object" && !indexed.has(entry)) {
      indexed.add(entry);
      Object.values(entry).forEach(index);
    }
  }

  function refresh() {
    // Translation namespaces load asynchronously, sometimes after recording starts.
    for (const language of Object.values(resources)) {
      Object.values(language).forEach(index);
    }
  }

  function filterText(value: string) {
    const text = value.trim();
    if (!text || labels.has(text)) return value;
    if (
      text.length < 512 &&
      labels.has(text.replace(clock, "#").replace(quantity, "#"))
    )
      return value;
    return mask(value);
  }

  return { refresh, filterText };
}

import type { SourceNode } from "@marketing/blog/content";
import { parseGB } from "@marketing/blog/storage";

const attributes = {
  Chart: ["title", "type", "unit"],
  StorageCalculator: ["title", "initialGB", "monthlyGB"],
  Demo: ["title", "fallback", "illustration"],
};
export const experienceTextLimits = { title: 120, unit: 20, fallback: 500 };

type ExperienceNode = SourceNode & { name: keyof typeof attributes };
export function isExperience(node: SourceNode): node is ExperienceNode {
  return (
    (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
    !!node.name &&
    Object.hasOwn(attributes, node.name)
  );
}

export type Experience =
  | {
      kind: "chart";
      title: string;
      type: "bar" | "line";
      unit: string;
      labels: [string, string];
      points: { label: string; value: string; fraction: number }[];
    }
  | { kind: "calculator"; title: string; initial: number; monthly: number }
  | {
      kind: "demo";
      title: string;
      fallback: string;
      source: string;
      illustration: "folder" | "clock" | "cloud" | "drive";
    };

export function parseExperience(
  node: ExperienceNode,
  fail: (message: string) => never,
): Experience {
  const values = new Map<string, string>();
  for (const { type, name, value } of node.attributes ?? []) {
    if (
      type !== "mdxJsxAttribute" ||
      !name ||
      !attributes[node.name].includes(name) ||
      values.has(name) ||
      typeof value !== "string"
    )
      return fail(
        `Use only unique, quoted ${node.name} attributes: ${attributes[node.name].join(", ")}.`,
      );
    values.set(name, value.trim());
  }
  function required(key: keyof typeof experienceTextLimits) {
    const max = experienceTextLimits[key];
    const value = values.get(key);
    if (!value || value.length > max)
      return fail(`${node.name} requires ${key} (1–${max} characters).`);
    return value;
  }
  const title = required("title");
  const children = node.children ?? [];
  if (node.name === "StorageCalculator") {
    if (children.length) return fail("Use a self-closing StorageCalculator.");
    function amount(key: "initialGB" | "monthlyGB") {
      return (
        parseGB(values.get(key) ?? "") ??
        fail(
          `StorageCalculator requires ${key} from 0 to 1,000,000 GB with up to three decimal places.`,
        )
      );
    }
    return {
      kind: "calculator",
      title,
      initial: amount("initialGB"),
      monthly: amount("monthlyGB"),
    };
  }
  const [child] = children;
  if (node.name === "Demo") {
    const illustration = values.get("illustration") ?? "folder";
    if (
      illustration !== "folder" &&
      illustration !== "clock" &&
      illustration !== "cloud" &&
      illustration !== "drive"
    )
      return fail(
        'Demo illustration must be "folder", "clock", "cloud" or "drive".',
      );
    if (
      children.length !== 1 ||
      child?.type !== "code" ||
      (child.lang !== "js" && child.lang !== "javascript") ||
      !child.value?.trim() ||
      child.value.length > 64_000
    )
      return fail(
        "Demo requires one fenced js block (up to 64,000 characters).",
      );
    return {
      kind: "demo",
      title,
      illustration,
      fallback: required("fallback"),
      source: child.value,
    };
  }
  const type = values.get("type");
  if (type !== "bar" && type !== "line")
    return fail('Chart type must be "bar" or "line".');
  const unit = values.has("unit") ? required("unit") : "";
  if (children.length !== 1 || child?.type !== "table")
    return fail("Chart requires one two-column Markdown table.");
  const [labels, ...rows] = (child.children ?? []).map(
    (row): [string, string] => {
      const cells = row.children ?? [];
      function cellText(cell?: SourceNode) {
        const [text] = cell?.children ?? [];
        if (
          cell?.children?.length !== 1 ||
          text?.type !== "text" ||
          !text.value?.trim() ||
          text.value.length > 80
        )
          return fail("Use plain text in each chart cell (1–80 characters).");
        return text.value.trim();
      }
      if (cells.length !== 2)
        return fail("Each chart row needs a label and a value.");
      return [cellText(cells[0]), cellText(cells[1])];
    },
  );
  if (!labels || rows.length < 2 || rows.length > 24)
    return fail("Include column headers and 2–24 data rows in the chart.");
  const maximum = Math.max(...rows.map(([, value]) => Number(value)));
  const points = rows.map(([label, value]) => {
    if (!/^\d{1,12}(?:\.\d{1,12})?$/.test(value))
      return fail(
        `Invalid value for “${label}”. Use a nonnegative decimal without a unit or thousands separators.`,
      );
    return { label, value, fraction: maximum ? Number(value) / maximum : 0 };
  });
  return { kind: "chart", title, type, labels, points, unit };
}

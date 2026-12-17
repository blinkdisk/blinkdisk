import { readFileSync } from "node:fs";
import { BlogContentError, parseContent } from "@marketing/blog/content";
import { parseGB, projection } from "@marketing/blog/storage";
import { describe, expect, it } from "vitest";

const story = readFileSync(
  new URL("../../examples/interactive.md", import.meta.url),
  "utf8",
);
const calculator =
  '<StorageCalculator title="Estimate" initialGB="50" monthlyGB="0.05" />';
const chart =
  '<Chart title="Growth" type="line">\n\n| Day | Size |\n| --- | --- |\n| Yesterday | 0 |\n| Today | 0.000000000001 |\n\n</Chart>';
const demo =
  '<Demo title="Test" fallback="Explanation">\n\n```js\npostMessage("OK")\n```\n\n</Demo>';

describe("interactive blog blocks", () => {
  it("parses the author example in order without mistaking demo code for prose or headings", () => {
    const { nodes, headings, readingTime } = parseContent(story);
    const blocks = nodes.flatMap(({ experience }) => experience ?? []);
    expect(blocks.map((block) => block.kind)).toEqual([
      "demo",
      "chart",
      "chart",
      "calculator",
      "demo",
    ]);
    expect(blocks[0]).toMatchObject({
      illustration: "clock",
      source: expect.stringContaining("Interview.wav"),
    });
    expect(blocks[1]).toMatchObject({ type: "bar", unit: "GB" });
    expect(blocks[2]).toMatchObject({
      type: "line",
      labels: ["When", "Storage"],
    });
    expect(blocks[3]).toMatchObject({ initial: 120, monthly: 5 });
    expect(blocks[4]).toMatchObject({
      illustration: "cloud",
      source: expect.stringContaining("Mbps"),
    });
    expect(headings).toHaveLength(3);
    expect(readingTime).toBe(1);
    expect(
      parseContent(demo.replace('postMessage("OK")', "// a ".repeat(400)))
        .readingTime,
    ).toBe(1);
  });

  it("keeps exact decimal labels and never interprets demo text as article markup", () => {
    const source = `</script><img src=x onerror=alert()>`;
    const { nodes } = parseContent(
      `${chart}\n\n${demo.replace('postMessage("OK")', source)}`,
    );
    expect(nodes[0]?.experience).toMatchObject({
      points: [{ value: "0" }, { value: "0.000000000001" }],
    });
    expect(nodes[1]).toEqual({
      tag: "",
      props: {},
      children: [],
      experience: {
        kind: "demo",
        title: "Test",
        illustration: "folder",
        fallback: "Explanation",
        source,
      },
    });
    expect(
      parseContent("```js\npostMessage('example')\n```").nodes[0]?.tag,
    ).toBe("Code");
  });

  it("counts visible demo copy but excludes source code and chart rows from reading time", () => {
    const article = `${"word ".repeat(199)}\n\n${chart}\n\n${demo}`;
    expect(parseContent(article).readingTime).toBe(1);
    expect(
      parseContent(article.replace("Explanation", "Keep both")).readingTime,
    ).toBe(2);
  });

  it("uses the same fallback limit for validation, recovery and reading time", () => {
    const limit = "x".repeat(500);
    const valid = demo.replace("Explanation", limit);
    expect(parseContent(valid).nodes[0]?.experience).toMatchObject({
      fallback: limit,
    });
    const options = { recoverExperiences: true };
    const broken = parseContent(valid.replace("```js", "```html"), options);
    expect(broken.nodes[0]?.children[0]?.text).toBe(limit);

    const tooLong = demo.replace("Explanation", `${"a ".repeat(250)}b`);
    expect(() => parseContent(tooLong)).toThrow("fallback (1–500 characters)");
    const recovered = parseContent(tooLong, options);
    expect(recovered.nodes[0]?.children[0]?.text).toBe(
      "This demo is unavailable.",
    );
    expect(recovered.readingTime).toBe(1);
  });

  it.each([
    "initialGB",
    "monthlyGB",
  ])("explains the numeric range for missing or invalid %s", (key) => {
    for (const value of ["", `${key}=""`, `${key}="-1"`]) {
      const block = calculator.replace(new RegExp(`${key}="[^"]+"`), value);
      expect(() => parseContent(block)).toThrow(
        `${key} from 0 to 1,000,000 GB`,
      );
    }
  });

  it("recovers a plain data table and the calculator formula in public articles", () => {
    const invalidChart = chart.replace('type="line"', 'type="pie" unit="GB"');
    const invalidCalculator = calculator.replace('monthlyGB="0.05"', "");
    const { nodes } = parseContent(`${invalidChart}\n\n${invalidCalculator}`, {
      recoverExperiences: true,
    });
    expect(nodes[0]?.tag).toBe("table");
    expect(nodes[0]?.children[0]).toMatchObject({
      tag: "caption",
      children: [{ text: "Growth (GB)" }],
    });
    expect(
      nodes[0]?.children[2]?.children[1]?.children[1]?.children[0]?.text,
    ).toBe("0.000000000001");
    expect(nodes[1]?.children[0]?.text).toContain(
      "12 times your monthly increase",
    );
  });

  it("never promotes active markup in malformed charts or demos into article content", () => {
    const badChart = chart.replace("Today", '<img src="/tracking" />');
    const badDemo = demo.replace('fallback="Explanation"', "");
    const { nodes } = parseContent(`${badChart}\n\n${badDemo}`, {
      recoverExperiences: true,
    });
    expect(nodes.map((node) => node.children[0]?.text)).toEqual([
      "This chart is unavailable.",
      "This demo is unavailable.",
    ]);
    expect(
      nodes.every(
        (node) =>
          node.tag === "p" && node.children.length === 1 && !node.experience,
      ),
    ).toBe(true);
  });

  it("distinguishes tiny increments from zero and handles a flat zero series", () => {
    const source = chart.replace("| Yesterday | 0 |", "| Yesterday | 100 |");
    const scaled = parseContent(source).nodes[0]?.experience;
    expect(scaled).toMatchObject({
      points: [{ fraction: 1 }, { fraction: 1e-14 }],
    });
    const flat = parseContent(chart.replace("0.000000000001", "0")).nodes[0]
      ?.experience;
    expect(flat).toMatchObject({ points: [{ fraction: 0 }, { fraction: 0 }] });
  });

  it.each([
    calculator.replace('"50"', "{50}"),
    calculator.replace('"50"', '"0" initialGB="1"'),
    calculator.replace('monthlyGB="0.05"', "monthlyGB"),
    calculator.replace("0.05", "-1"),
    calculator.replace("/>", ">Nested</StorageCalculator>"),
    `Text ${calculator}`,
    `<div>\n\n${calculator}\n\n</div>`,
    chart.replace("line", "pie"),
    chart.replace("Today", "**Today**"),
    chart.replace("0.000000000001", "3 GB"),
    chart.replace("0.000000000001", "1 | extra"),
    chart.replace("0.000000000001", ""),
    chart.replace("| Yesterday | 0 |", "| Yesterday | 0 |\n".repeat(24)),
    demo.replace("fallback=", "onclick="),
    demo.replace(
      "fallback=",
      'illustration="https://example.com/image" fallback=',
    ),
    demo.replace('fallback="Explanation"', ""),
    demo.replace("```js", "```html"),
    demo.replace('postMessage("OK")', ""),
    demo.replace('postMessage("OK")', "a".repeat(64001)),
    demo.replace("</Demo>", '<img src="/x" />\n\n</Demo>'),
    '<blog-demo data-source="example" />',
  ])("rejects malformed or out-of-scope block %# with a line number", (source) => {
    expect(() => parseContent(`Intro\n\n${source}`)).toThrow(/line 3|line 5/);
  });

  it("recovers only the affected public block and still rejects unsafe article HTML", () => {
    const invalid = demo.replace("```js", "```html");
    const options = { recoverExperiences: true };
    const { nodes } = parseContent(
      `${invalid}\n\n${calculator}\n\nAfter`,
      options,
    );
    expect(nodes[0]).toMatchObject({
      tag: "p",
      children: [{ text: "Explanation" }],
    });
    expect(nodes[0]?.experience).toBeUndefined();
    expect(nodes[1]?.experience?.kind).toBe("calculator");
    expect(nodes[2]?.children[0]?.text).toBe("After");
    expect(() => parseContent(`${invalid}\n\n<script />`, options)).toThrow(
      BlogContentError,
    );
  });
});

describe("storage estimates", () => {
  it("uses 12 monthly additions, including fractional and zero growth", () => {
    expect(projection(120, 5).points.map((p) => p.value)).toEqual([
      "120",
      "135",
      "150",
      "165",
      "180",
    ]);
    expect(projection(0.1, 0.001).total).toBe("0.112");
    expect(projection(1_000_000, 1_000_000).total).toBe("13,000,000");
    expect(projection(2, 0).points.every((p) => p.fraction === 1)).toBe(true);
    expect(projection(0, 0).points.every((p) => p.fraction === 0)).toBe(true);
    expect(parseGB(".001")).toBe(0.001);
  });
  it.each([
    "",
    " ",
    "-1",
    "1e+4",
    "Infinity",
    "0.0001",
    "1,000",
    "1000001",
    "1.2.3",
  ])("rejects %s", (text) => expect(parseGB(text)).toBeNull());
});

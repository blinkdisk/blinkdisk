import {
  getHistoryTrend,
  VaultStats,
} from "@desktop/components/vaults/stat-card";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    language: "en",
    t: (key: string) => key,
  }),
}));

describe("VaultStats", () => {
  function renderDays(days: number) {
    const stats = { totalSize: 100, fileCount: 12, directoryCount: 0 };
    return renderToStaticMarkup(
      createElement(VaultStats, {
        stats,
        history: {
          totalSize: Array(days).fill(stats.totalSize),
          fileCount: Array(days).fill(stats.fileCount),
          directoryCount: Array(days).fill(stats.directoryCount),
        },
      }),
    );
  }

  it("shows a first-day total for each metric without a trend or range control", () => {
    const markup = renderDays(1);
    expect(markup).toContain("100 B");
    expect(markup).toContain(">12<");
    expect(markup).toContain(">0<");
    expect(markup.match(/>new</g)).toHaveLength(3);
    expect(markup).not.toContain('type="range"');
    expect(markup).not.toContain("stat-chart");
    expect(markup).not.toContain("0%");
  });

  it("lets a short history be explored from its first day through today", () => {
    const markup = renderDays(3);
    expect(markup.match(/type="range"/g)).toHaveLength(3);
    expect(markup.match(/min="0" max="2"/g)).toHaveLength(3);
    expect(markup.match(/value="2"/g)).toHaveLength(3);
    expect(markup).not.toContain(">period<");
  });

  it("retains the 30-day controls and labels for a full history", () => {
    const markup = renderDays(30);
    expect(markup.match(/min="0" max="29"/g)).toHaveLength(3);
    expect(markup.match(/>period</g)).toHaveLength(3);
    expect(markup.match(/aria-label="explore"/g)).toHaveLength(3);
  });
});

describe("getHistoryTrend", () => {
  it.each([
    { history: [10, 10, 10], name: "steady history" },
    { history: [0, 0, 0], name: "all-zero history" },
    { history: undefined, name: "missing history" },
  ])("returns flat for $name", ({ history }) => {
    expect(getHistoryTrend(history)).toEqual({
      direction: "flat",
      percent: 0,
    });
  });

  it("does not claim zero growth when there was no baseline", () => {
    expect(getHistoryTrend([0, 0, 100])).toEqual({
      direction: "new",
      percent: null,
    });
  });

  it("returns up for positive change", () => {
    expect(getHistoryTrend([10, 15])).toEqual({
      direction: "up",
      percent: 50,
    });
  });

  it("returns down for negative change", () => {
    expect(getHistoryTrend([10, 5])).toEqual({
      direction: "down",
      percent: 50,
    });
  });
});

import { BackupProgress } from "@desktop/components/backups/progress";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    t: (key: string, values = {}) => [key, ...Object.values(values)].join(" "),
  }),
}));

const upload = {
  cachedBytes: 10,
  hashedBytes: 40,
  cachedFiles: 1,
  hashedFiles: 2,
  directory: "/documents",
};

describe("backup progress accessibility", () => {
  it("reports processed bytes without a numeric value until a total is known", () => {
    const markup = renderToStaticMarkup(<BackupProgress upload={upload} />);
    expect(markup).toContain('role="progressbar"');
    expect(markup).toContain('aria-label="label"');
    expect(markup).toContain('aria-valuetext="description.fallback 50 B');
    expect(markup).not.toContain("aria-valuenow");
  });

  it.each([
    [0, 0],
    [0.5, 50],
    [1.2, 100],
  ])("exposes a bounded percentage for a fraction of %s", (progress, percentage) => {
    const markup = renderToStaticMarkup(
      <BackupProgress upload={{ ...upload, estimatedBytes: 100, progress }} />,
    );
    expect(markup).toContain(`aria-valuenow="${percentage}"`);
    expect(markup).not.toMatch(/ph-no-capture|ph-mask/);
    expect(markup).toMatch(
      /aria-valuetext="value title.default [^"]*description.total/,
    );
  });
});

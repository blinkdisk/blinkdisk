import { useAppForm } from "@blinkdisk/forms/use-app-form";
import { RestoreDirectoryDialog } from "@desktop/components/dialogs/restore-directory";
import { formatBackupDate } from "@desktop/lib/backup";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const state = vi.hoisted(() => ({
  isEmpty: false,
  isError: false,
  type: "UNPACKED",
  backup: { startTime: "2026-10-24T10:00:00Z", description: "Personal data" },
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/ui/dialog", () => {
  const Content = ({ children }: PropsWithChildren) => children;
  return {
    Dialog: Content,
    DialogContent: "div",
    DialogHeader: Content,
    DialogTitle: Content,
    DialogDescription: Content,
  };
});
vi.mock("@desktop/hooks/state/use-restore-directory-dialog", () => ({
  useRestoreDirectoryDialog: () => ({
    isOpen: true,
    options: {
      directoryId: "folder",
      path: [{ name: "Settings" }],
      backup: state.backup,
    },
  }),
}));
vi.mock("@desktop/hooks/forms/use-restore-directory-form", () => ({
  useRestoreDirectoryForm: () =>
    useAppForm({
      defaultValues: {
        type: state.type,
        filePath: "/sample/notes.zip",
        directoryPath: "/sample",
        compress: false,
        confirmed: false,
      },
    }),
}));
vi.mock("@desktop/hooks/queries/use-directory-empty", () => ({
  useDirectoryEmpty: () => ({ data: state.isEmpty, isError: state.isError }),
}));

describe("restore destination warning", () => {
  beforeEach(() => {
    state.isError = false;
  });

  it("masks the folder, backup name and destination while keeping the date and controls visible", () => {
    state.type = "UNPACKED";
    const markup = renderToStaticMarkup(<RestoreDirectoryDialog />);
    expect(markup).not.toContain("ph-no-capture");
    expect(markup).not.toMatch(/<(?:div|form|button)[^>]*ph-mask/);
    expect(markup).toMatch(/<p[^>]*ph-mask[^>]*>Settings<\/p>/);
    expect(markup).toContain(
      `${formatBackupDate(state.backup)} · <span class="ph-mask">Personal data</span>`,
    );
    expect(markup).toMatch(/<span[^>]*ph-mask[^>]*>\/sample<\/span>/);
    expect(markup).toContain("submit");
  });

  it("explains an inaccessible folder instead of offering a stale confirmation", () => {
    state.isError = true;
    state.isEmpty = false;
    state.type = "UNPACKED";
    const markup = renderToStaticMarkup(<RestoreDirectoryDialog />);
    expect(markup).toContain("unavailable.description");
    expect(markup).not.toContain("confirmed.label");
  });

  it.each([
    ["UNPACKED", false, true],
    ["UNPACKED", true, false],
    ["ZIP", false, false],
  ] as const)("shows the warning and confirmation together for %s with empty=%s", (type, empty, warn) => {
    state.type = type;
    state.isEmpty = empty;
    const markup = renderToStaticMarkup(<RestoreDirectoryDialog />);
    expect(markup.includes("warning.description")).toBe(warn);
    expect(markup.includes("confirmed.label")).toBe(warn);
    expect(markup).toContain(type === "ZIP" ? "createZip" : "submit");
  });
});

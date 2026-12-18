import { DeleteSourceDialog } from "@desktop/components/dialogs/delete-source";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const selection = vi.hoisted(() => ({
  source: undefined as
    | Pick<CoreSourceItem, "type" | "name" | "source">
    | undefined,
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
    DialogFooter: Content,
  };
});

vi.mock("@desktop/hooks/mutations/core/use-delete-source", () => ({
  useDeleteSource: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@desktop/hooks/state/use-delete-source-dialog", () => ({
  useDeleteSourceDialog: () => ({
    isOpen: true,
    setIsOpen: vi.fn(),
    options: { sourceId: "archive" },
  }),
}));

vi.mock("@desktop/hooks/use-source", () => ({
  useSource: () => ({ data: selection.source }),
}));

describe("source deletion confirmation", () => {
  it.each([
    ["directory", "folder"],
    ["file", "file"],
    ["symlink", "file"],
  ] as const)("identifies the selected %s and device", (type, label) => {
    selection.source = {
      type,
      name: "Archive",
      source: { host: "MacBook", userName: "alex", path: "/work/archive" },
    };

    const markup = renderToStaticMarkup(<DeleteSourceDialog />);
    expect(markup).toContain(`title.${label}`);
    expect(markup).not.toContain("ph-no-capture");
    expect(markup).not.toMatch(/<div[^>]*ph-mask/);
    expect(markup).toMatch(/<p[^>]*ph-mask[^>]*>Archive<\/p>/);
    expect(markup).toMatch(
      /<p[^>]*ph-mask[^>]*>alex@MacBook · \/work\/archive<\/p>/,
    );
    expect(markup).not.toContain(' disabled=""');
  });

  it("disables deletion until the selected source is available", () => {
    selection.source = undefined;
    const markup = renderToStaticMarkup(<DeleteSourceDialog />);
    expect(markup).toMatch(
      /<button[^>]* disabled=""[^>]*>[^<]*<span[^>]*>continue/,
    );
  });
});

import { DirectoryBreadcrumb } from "@desktop/components/directories/breadcrumb";
import { DirectoryMount } from "@desktop/components/directories/mount";
import { DirectoryTable } from "@desktop/components/directories/table";
import type { DirectoryItem } from "@desktop/hooks/queries/core/use-directory";
import type { RowSelectionState, TableOptions } from "@tanstack/react-table";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const controls = vi.hoisted(() => ({
  header: vi.fn(),
  keyDown: vi.fn(),
  filter: "",
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    t: (key: string, args?: { formatted?: string }) =>
      args?.formatted ? `${key} ${args.formatted}` : key,
  }),
}));
vi.mock("@desktop/hooks/mutations/core/use-start-restore", () => ({
  useStartRestore: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@desktop/hooks/mutations/core/use-stop-mount", () => ({
  useStopMount: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ className, children }: ComponentProps<"a">) => (
    <a className={className} href="/">
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}));
vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: () => ({
    getVirtualItems: () => [{ index: 0, start: 0, size: 48 }],
    getTotalSize: () => 48,
  }),
}));
vi.mock("@blinkdisk/ui/checkbox", () => ({
  Checkbox: (props: { "aria-label": string }) => {
    if (props["aria-label"] === "selectAll") controls.header(props);
    return null;
  },
}));
vi.mock("@blinkdisk/ui/table", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@blinkdisk/ui/table")>()),
  Table: ({ onKeyDown, children }: ComponentProps<"table">) => {
    controls.keyDown(onKeyDown);
    return <table>{children}</table>;
  },
}));
vi.mock("@tanstack/react-table", async (importOriginal) => {
  const table = await importOriginal<typeof import("@tanstack/react-table")>();
  return {
    ...table,
    useReactTable: (options: TableOptions<DirectoryItem>) =>
      table.useReactTable({
        ...options,
        state: {
          ...options.state,
          columnVisibility: {},
          columnFilters: controls.filter
            ? [{ id: "name", value: controls.filter }]
            : [],
        },
      }),
  };
});

const items: DirectoryItem[] = Array.from({ length: 500 }, (_, index) => ({
  id: `id-${index}`,
  objectId: "same-content",
  type: "FILE",
  name: `file-${index}.${index % 2 === 0 ? "jpg" : "pdf"}`,
  meta: { mode: "0644", uid: 501, gid: 20 },
  stats: { size: 1 },
  modifiedAt: "2026-01-01",
}));

function render(initial: RowSelectionState, filter = "") {
  let selection = initial;
  controls.filter = filter;
  const markup = renderToStaticMarkup(
    <DirectoryTable
      directoryId="folder"
      items={items}
      breadcrumb={null}
      selection={selection}
      selectedIds={Object.keys(selection)}
      onSelectionChange={(update) => {
        selection = typeof update === "function" ? update(selection) : update;
      }}
    />,
  );
  return {
    markup,
    header: controls.header.mock.lastCall?.[0],
    keyDown: controls.keyDown.mock.lastCall?.[0],
    selection: () => selection,
  };
}

describe("directory browser", () => {
  it("masks path segments even when one matches the root link label", () => {
    const markup = renderToStaticMarkup(
      <DirectoryBreadcrumb
        rootId="root"
        path={[
          { objectId: "a", name: "Photos" },
          { objectId: "b", name: "root" },
        ]}
      />,
    );
    expect(markup).not.toContain("ph-no-capture");
    expect(markup.match(/ph-mask/g)).toHaveLength(2);
    expect(markup).toMatch(/<a[^>]*>root<\/a>/);
    expect(markup).toMatch(/<span[^>]*ph-mask[^>]*>Photos<\/span>/);
    expect(markup).toMatch(/<span[^>]*ph-mask[^>]*>root<\/span>/);
  });

  it("masks the mount path while keeping the status and stop button visible", () => {
    const markup = renderToStaticMarkup(
      <DirectoryMount
        rootId="root"
        mount={{ root: "root", path: "/mnt/private" }}
      />,
    );
    expect(markup).not.toContain("ph-no-capture");
    expect(markup.match(/ph-mask/g)).toHaveLength(1);
    expect(markup).toMatch(/<p[^>]*ph-mask[^>]*>\/mnt\/private<\/p>/);
    expect(markup).toContain("active.title");
    expect(markup).toContain("stop.button");
  });

  it("masks only the filename, extension, permissions and owner IDs in replay", () => {
    const { markup } = render({});
    expect(markup).not.toContain("ph-no-capture");
    expect(markup.match(/ph-mask/g)).toHaveLength(5);
    expect(markup).toMatch(/<span[^>]*ph-mask[^>]*>file-0\.jpg<\/span>/);
    expect(markup).toMatch(/<span[^>]*ph-mask[^>]*>JPG<\/span>/);
    expect(markup).toMatch(/<td[^>]*ph-mask[^>]*>0644<\/td>/);
    expect(markup).toMatch(/<td[^>]*ph-mask[^>]*>501<\/td>/);
    expect(markup).toMatch(/<td[^>]*ph-mask[^>]*>20<\/td>/);
    expect(markup).toContain("data-directory-action");
    expect(markup).toContain("1 B");
    expect(markup).toContain("<time");
  });

  it("selects search matches beyond the viewport and keeps hidden choices intact", () => {
    const table = render({ "id-1": true }, "jpg");
    expect(table.header).toMatchObject({
      checked: false,
      indeterminate: false,
    });
    expect(table.markup).toContain("hidden 1");
    table.header.onCheckedChange(true);
    expect(Object.keys(table.selection())).toHaveLength(251);
    expect(table.selection()["id-498"]).toBe(true);
    expect(table.selection()["id-499"]).toBeUndefined();
    const selected = render(table.selection(), "jpg");
    expect(selected.header).toMatchObject({
      checked: true,
      indeterminate: false,
    });
    selected.header.onCheckedChange(false);
    expect(selected.selection()).toEqual({ "id-1": true });
  });

  it.each([
    "ctrlKey",
    "metaKey",
  ])("uses %s+A within the list and clears the whole selection with Escape", (modifier) => {
    const table = render({ "id-1": true, "id-2": true }, "pdf");
    expect(table.header).toMatchObject({ checked: false, indeterminate: true });
    const preventDefault = vi.fn();
    table.keyDown({ key: "a", [modifier]: true, preventDefault });
    expect(Object.keys(table.selection())).toHaveLength(251);
    expect(table.selection()["id-499"]).toBe(true);
    table.keyDown({ key: "Escape", preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(2);
    expect(table.selection()).toEqual({});
  });
});

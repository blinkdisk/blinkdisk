import { SourceDropzone } from "@desktop/components/sources/dropzone";
import { inspectDrop } from "@desktop/lib/source-selection";
import { renderToStaticMarkup } from "react-dom/server";
import { toast } from "sonner";

const state = vi.hoisted(() => ({
  cleanup: () => {},
  open: vi.fn(),
  modal: false,
  drag: null as string | null,
}));

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useEffect: (mount: () => () => void) => {
    state.cleanup = mount();
  },
  useState: () => [
    state.drag,
    (value: string | null) => {
      state.drag = value;
    },
  ],
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    t: (key: string, values?: { vault: string }) =>
      [key, values?.vault].join(" "),
  }),
}));
vi.mock("@desktop/hooks/queries/use-vault", () => ({
  useVault: () => ({ data: { id: "drive", name: "Travel Photos" } }),
}));
vi.mock("@desktop/hooks/queries/use-vault-status", () => ({
  useVaultStatus: () => ({ running: true }),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "local" }),
}));
vi.mock("@desktop/hooks/state/use-create-source-dialog", () => ({
  useCreateSourceDialog: () => ({ openCreateSource: state.open }),
}));
vi.mock("@desktop/lib/source-selection", () => ({ inspectDrop: vi.fn() }));

function drag(count = 1) {
  const files = Array.from({ length: count }, () => new File([], "item"));
  return {
    preventDefault: vi.fn(),
    dataTransfer: {
      types: ["Files"],
      files,
      items: files.map(() => ({ kind: "file" })),
      dropEffect: "",
    },
  };
}

describe("window-level source drops", () => {
  const selection = { path: "/work", type: "directory", name: "work" } as const;
  const handlers = new Map<string, (event: unknown) => void | Promise<void>>();

  beforeEach(() => {
    vi.clearAllMocks();
    state.modal = false;
    state.drag = null;
    vi.mocked(inspectDrop).mockResolvedValue(selection);
    vi.stubGlobal("document", { querySelector: () => state.modal });
    vi.stubGlobal("window", {
      addEventListener: handlers.set.bind(handlers),
      removeEventListener: handlers.delete.bind(handlers),
    });
    renderToStaticMarkup(<SourceDropzone />);
  });

  afterEach(() => {
    state.cleanup();
    vi.unstubAllGlobals();
  });

  it("shows the destination before handing one file to the review dialog", async () => {
    const event = drag();
    handlers.get("dragover")?.(event);
    expect(event.dataTransfer.dropEffect).toBe("copy");
    expect(renderToStaticMarkup(<SourceDropzone />)).toContain("Travel Photos");
    await handlers.get("drop")?.(event);
    expect(inspectDrop).toHaveBeenCalledWith("drive", event.dataTransfer.files);
    expect(state.open).toHaveBeenCalledWith(selection);
  });

  it("warns before a multiple drop and clears the overlay on cancellation", () => {
    const event = drag(2);
    handlers.get("dragover")?.(event);
    expect(event.dataTransfer.dropEffect).toBe("none");
    expect(state.drag).toBe("multiple");
    handlers.get("dragleave")?.({ relatedTarget: null });
    expect(state.drag).toBeNull();
    expect(state.open).not.toHaveBeenCalled();
  });

  it("ignores drops over another dialog and prevents file navigation", async () => {
    state.modal = true;
    const event = drag();
    await handlers.get("drop")?.(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(inspectDrop).not.toHaveBeenCalled();
  });

  it("discards a pending check when leaving the vault", async () => {
    const pending = handlers.get("drop")?.(drag());
    state.cleanup();
    await pending;
    expect(handlers.size).toBe(0);
    expect(state.open).not.toHaveBeenCalled();
  });

  it("reports a duplicate without opening a second dialog", async () => {
    vi.mocked(inspectDrop).mockResolvedValue({ error: "duplicate" });
    await handlers.get("drop")?.(drag());
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining("selection.duplicate"),
    );
    expect(state.open).not.toHaveBeenCalled();
  });
});

// @vitest-environment jsdom

import { SourceDropzone } from "@desktop/components/sources/dropzone";
import { inspectDrop } from "@desktop/lib/source-selection";
import { mount } from "@desktop/test/mount";
import { act } from "react";
import { toast } from "sonner";

const state = vi.hoisted(() => ({
  open: vi.fn(),
  create: vi.fn(),
  navigate: vi.fn(async () => {}),
  route: "",
  vaultId: undefined as string | undefined,
  running: true,
  vaults: [
    { id: "drive", name: "Travel Photos", provider: "EXTERNAL_DRIVE" },
    { id: "cloud", name: "Personal", provider: "CLOUDBLINK" },
  ],
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: () => ({ route: state.route, path: state.route }),
  useNavigate: () => state.navigate,
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => {
  const t = (key: string, values?: { vault?: string; count?: number }) =>
    [key, values?.vault ?? values?.count].join(" ");
  return { useAppTranslation: () => ({ t }) };
});
vi.mock("@desktop/hooks/queries/use-vault", () => ({
  useVault: () => ({
    data: state.vaults.find(({ id }) => id === state.vaultId),
  }),
}));
vi.mock("@desktop/hooks/queries/use-vault-list", () => ({
  useVaultList: () => ({ data: state.vaults }),
}));
vi.mock("@desktop/hooks/queries/use-vault-status", () => ({
  useVaultStatus: () => ({ running: state.running }),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "local" }),
}));
vi.mock("@desktop/hooks/use-vault-id", () => ({
  useVaultId: () => ({ vaultId: state.vaultId }),
}));
vi.mock("@desktop/hooks/state/use-create-source-dialog", () => ({
  useCreateSourceDialog: () => ({ openCreateSource: state.open }),
}));
vi.mock("@desktop/hooks/state/use-create-vault-dialog", () => ({
  useCreateVaultDialog: () => ({ openCreateVault: state.create }),
}));
vi.mock("@desktop/lib/source-selection", () => ({ inspectDrop: vi.fn() }));

function drag(type: string, count = 1) {
  const files = Array.from(
    { length: count },
    (_, i) => new File([], `item${i}`),
  );
  const event = Object.assign(new Event(type, { cancelable: true }), {
    dataTransfer: {
      types: ["Files"],
      files,
      items: files.map(() => ({ kind: "file" })),
      dropEffect: "",
    },
  });
  window.dispatchEvent(event);
  return event;
}

function pressEscape() {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
}

async function choose(label: string) {
  const button = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
  ).find((button) => button.textContent?.includes(label));
  if (!button) throw new Error(`Missing choice: ${label}`);
  await act(async () => button.click());
}

const overview = "/$accountId/$vaultId/";
const selection = { path: "/work", type: "directory", name: "work" } as const;
function delayInspection() {
  let finish!: () => void;
  vi.mocked(inspectDrop).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () => resolve(selection);
    }),
  );
  return finish;
}

const items = [
  selection,
  { name: "Private", path: "/Private", type: "file" as const },
];

beforeEach(() => {
  vi.clearAllMocks();
  state.vaultId = "drive";
  state.route = overview;
  state.running = true;
  vi.mocked(inspectDrop).mockResolvedValue(selection);
});

describe("window-level source drops", () => {
  it("shows the destination before handing one file to the review dialog", async () => {
    const { container } = await mount(<SourceDropzone />);
    await act(async () => {
      expect(drag("dragover").dataTransfer.dropEffect).toBe("copy");
    });
    expect(container.querySelector(".ph-mask")?.textContent).toContain(
      "Travel Photos",
    );
    expect(
      container.querySelector("h2")?.closest(".ph-mask, .ph-no-capture"),
    ).toBeNull();
    await act(async () => {
      const event = drag("drop");
      expect(inspectDrop).toHaveBeenCalledWith(
        "drive",
        event.dataTransfer.files,
        expect.any(AbortSignal),
      );
    });
    expect(state.open).toHaveBeenCalledWith(selection);
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("accepts multiple items and clears the overlay on cancellation", async () => {
    const { container } = await mount(<SourceDropzone />);
    await act(async () => {
      expect(drag("dragover", 2).dataTransfer.dropEffect).toBe("copy");
    });
    expect(container.textContent).toContain("dropzone.multiple");
    await act(async () => {
      window.dispatchEvent(new Event("dragleave"));
    });
    expect(container.textContent).toBe("");
    expect(state.open).not.toHaveBeenCalled();
  });

  it("opens all accepted items together and does not expose skipped paths", async () => {
    await mount(<SourceDropzone />);
    vi.mocked(inspectDrop).mockResolvedValue({ items, skipped: 1 });
    await act(async () => {
      drag("drop", 3);
    });
    expect(state.open).toHaveBeenCalledExactlyOnceWith(items);
    expect(toast.info).toHaveBeenCalledWith(
      expect.stringContaining("selection.skipped"),
    );
    expect(JSON.stringify(vi.mocked(toast.info).mock.calls)).not.toContain(
      "Private",
    );
  });

  it("ignores another drop while checking and supports Escape cancellation", async () => {
    const { container } = await mount(<SourceDropzone />);
    const finish = delayInspection();
    await act(async () => {
      drag("drop", 2);
    });
    expect(container.textContent).toContain("dropzone.checking");
    await act(async () => {
      drag("drop");
      pressEscape();
      finish();
    });
    expect(inspectDrop).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe("");
    expect(state.open).not.toHaveBeenCalled();
    await act(async () => {
      drag("drop");
    });
    expect(state.open).toHaveBeenCalledTimes(1);
  });

  it("ignores drops over another dialog and prevents file navigation", async () => {
    await mount(
      <>
        <SourceDropzone />
        <div role="dialog" />
      </>,
    );
    await act(async () => {
      expect(drag("drop").defaultPrevented).toBe(true);
    });
    expect(inspectDrop).not.toHaveBeenCalled();
  });

  it("discards a pending check when leaving the vault", async () => {
    const { rerender } = await mount(<SourceDropzone />);
    const finish = delayInspection();
    await act(async () => {
      drag("drop");
    });
    await rerender(null);
    expect(vi.mocked(inspectDrop).mock.calls[0]?.[2]?.aborted).toBe(true);
    await act(async () => finish());
    expect(state.open).not.toHaveBeenCalled();
  });

  it("reports a duplicate without opening a second dialog", async () => {
    await mount(<SourceDropzone />);
    vi.mocked(inspectDrop).mockResolvedValue({ error: "duplicate" });
    await act(async () => {
      drag("drop");
    });
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining("selection.duplicate"),
    );
    expect(state.open).not.toHaveBeenCalled();
  });
});

describe("drops outside a vault", () => {
  beforeEach(() => {
    state.vaultId = undefined;
    state.route = "/$accountId/";
    state.running = false;
  });

  it.each([
    "/$accountId/",
    "/$accountId/cloudblink",
    "/$accountId/account",
  ])("chooses once on %s and reviews the original files only when the chosen vault is ready", async (from) => {
    state.route = from;
    const { rerender, container } = await mount(<SourceDropzone />);
    vi.mocked(inspectDrop).mockResolvedValue({ items, skipped: 0 });
    await act(async () => {
      drag("dragover", 2);
    });
    expect(container.textContent).toContain("dropzone.choose");
    await act(async () => {
      const event = drag("drop", 2);
      event.dataTransfer.files.length = 0;
    });
    expect(document.body.textContent).toContain("review 2");
    const choices = document.querySelectorAll('[role="dialog"] .ph-mask');
    expect(Array.from(choices, (node) => node.textContent)).toEqual([
      "Travel Photos",
      "Personal",
    ]);
    await choose("Personal");
    expect(state.navigate).toHaveBeenCalledExactlyOnceWith({
      to: "/$accountId/$vaultId",
      params: { vaultId: "cloud" },
    });
    state.route = overview;
    state.vaultId = "cloud";
    await rerender(<SourceDropzone />);
    expect(inspectDrop).not.toHaveBeenCalled();
    state.running = true;
    await rerender(<SourceDropzone />);
    expect(inspectDrop).toHaveBeenCalledExactlyOnceWith(
      "cloud",
      [
        expect.objectContaining({ name: "item0" }),
        expect.objectContaining({ name: "item1" }),
      ],
      expect.any(AbortSignal),
    );
    expect(state.open).toHaveBeenCalledExactlyOnceWith(items);
  });

  it("allows dismissal without keeping the files or switching vaults", async () => {
    const { rerender } = await mount(<SourceDropzone />);
    await act(async () => {
      drag("drop");
    });
    expect(document.body.textContent).toContain("review 1");
    await act(async () => pressEscape());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    state.route = overview;
    state.vaultId = "drive";
    state.running = true;
    await rerender(<SourceDropzone />);
    expect(state.navigate).not.toHaveBeenCalled();
    expect(inspectDrop).not.toHaveBeenCalled();
  });

  it.each([
    1, 2,
  ])("skips the picker for the only vault and reviews %i item(s) when ready", async (count) => {
    const vaults = state.vaults;
    state.vaults = vaults.slice(0, 1);
    onTestFinished(() => {
      state.vaults = vaults;
    });
    const { rerender, container } = await mount(<SourceDropzone />);
    if (count > 1)
      vi.mocked(inspectDrop).mockResolvedValue({ items, skipped: 0 });
    await act(async () => {
      drag("dragover", count);
    });
    expect(container.textContent).toContain("Travel Photos");
    await act(async () => {
      const event = drag("drop", count);
      event.dataTransfer.files.length = 0;
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(state.navigate).toHaveBeenCalledExactlyOnceWith({
      to: "/$accountId/$vaultId",
      params: { vaultId: "drive" },
    });
    state.route = overview;
    state.vaultId = "drive";
    await rerender(<SourceDropzone />);
    expect(inspectDrop).not.toHaveBeenCalled();
    state.running = true;
    await rerender(<SourceDropzone />);
    expect(vi.mocked(inspectDrop).mock.calls[0]?.[1]).toHaveLength(count);
    expect(state.open).toHaveBeenCalledExactlyOnceWith(
      count === 1 ? selection : items,
    );
  });

  it("drops the pending files when the account layout changes", async () => {
    const { rerender } = await mount(<SourceDropzone key="local" />);
    await act(async () => {
      drag("drop");
    });
    await choose("Travel Photos");
    state.route = overview;
    state.vaultId = "drive";
    state.running = true;
    await rerender(<SourceDropzone key="another-account" />);
    expect(inspectDrop).not.toHaveBeenCalled();
    expect(state.open).not.toHaveBeenCalled();
  });

  it("discards the drop if another vault opens instead", async () => {
    const { rerender } = await mount(<SourceDropzone />);
    await act(async () => {
      drag("drop");
    });
    await choose("Personal");
    state.route = overview;
    state.vaultId = "drive";
    state.running = true;
    await rerender(<SourceDropzone />);
    state.vaultId = "cloud";
    await rerender(<SourceDropzone />);
    expect(inspectDrop).not.toHaveBeenCalled();
    expect(state.open).not.toHaveBeenCalled();
  });

  it("offers vault creation when the account has no vaults", async () => {
    const vaults = state.vaults;
    state.vaults = [];
    try {
      await mount(<SourceDropzone />);
      await act(async () => {
        drag("drop");
      });
      await choose("vault:home.createVault");
      expect(state.create).toHaveBeenCalledOnce();
      expect(inspectDrop).not.toHaveBeenCalled();
    } finally {
      state.vaults = vaults;
    }
  });
});

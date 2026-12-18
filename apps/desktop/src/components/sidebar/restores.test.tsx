// @vitest-environment jsdom

import { SidebarRestores } from "@desktop/components/sidebar/restores";
import { mount } from "@desktop/test/mount";
import { act, type PropsWithChildren } from "react";

type Restore = Awaited<
  ReturnType<typeof window.electron.vault.restore.list>
>[number];

const state = vi.hoisted(() => ({
  account: "work",
  routeAccount: "work",
  data: [] as Restore[],
  isError: false,
  client: {},
  useQuery: vi.fn(),
  vaults: [{ id: "vault", name: "Personal vault" }],
  mutate: vi.fn(),
  toast: { error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/ui/button", () => ({
  Button: ({ children, ...props }: PropsWithChildren) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
}));
vi.mock("@tanstack/react-query", () => ({
  useMutation: () => ({ mutate: state.mutate }),
  useQueryClient: () => state.client,
  useQuery: (options: unknown) => {
    state.useQuery(options);
    return { data: state.data, isError: state.isError };
  },
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: state.routeAccount }),
}));
vi.mock("@desktop/hooks/queries/use-vault-list", () => ({
  useVaultList: () => ({ data: state.vaults }),
}));
vi.mock("@desktop/hooks/use-app-storage", () => ({
  useAppStorage: () => [state.account],
}));
vi.mock("@blinkdisk/ui/popover", () => ({
  Popover: ({ children }: PropsWithChildren) => children,
  PopoverTrigger: ({
    children,
    className,
  }: PropsWithChildren<{ className: string }>) => (
    <button type="button" className={className}>
      {children}
    </button>
  ),
  PopoverContent: ({
    children,
    className,
  }: PropsWithChildren<{ className: string }>) => (
    <aside className={className}>{children}</aside>
  ),
}));
vi.mock("sonner", () => ({ toast: state.toast }));

let view: Awaited<ReturnType<typeof mount>> | undefined;

async function update() {
  if (!view) view = await mount(<SidebarRestores />);
  else await view.rerender(<SidebarRestores />);
  return view.container.innerHTML;
}

async function render(status: Restore["status"], progress = 0.5) {
  state.data = [
    {
      id: "batch",
      vaultId: "vault",
      startedAt: 12345,
      status,
      progress,
      files: 2,
      destination: "/private/path",
    },
  ];
  return update();
}

describe("restore notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.account = "work";
    state.routeAccount = "work";
    state.client = {};
    state.isError = false;
    view = undefined;
    state.vaults = [{ id: "vault", name: "Personal vault" }];
  });

  it("waits for Electron to switch accounts before requesting or showing results", async () => {
    state.account = "local";
    expect(await render("COMPLETE")).toBe("");
    expect(state.useQuery.mock.calls[0]?.[0].enabled).toBe(false);
    state.account = "work";
    expect(await render("COMPLETE")).toContain("status.COMPLETE");
    expect(state.useQuery.mock.calls[1]?.[0].enabled).toBe(true);
  });

  it("refreshes empty history when a vault is added without announcing old failures", async () => {
    state.data = [];
    await update();
    expect(state.useQuery.mock.lastCall?.[0].queryKey).toEqual([
      "work",
      "restores",
      ["vault"],
    ]);
    const ids = state.useQuery.mock.lastCall?.[0].queryKey[2];
    await update();
    expect(state.useQuery.mock.lastCall?.[0].queryKey[2]).toBe(ids);
    state.vaults = [...state.vaults, { id: "added", name: "Newly connected" }];
    state.data = [
      {
        id: "historic",
        vaultId: "added",
        startedAt: 12345,
        status: "FAILED",
        progress: 0,
      },
    ];
    expect(await update()).toContain("Newly connected");
    expect(state.useQuery.mock.lastCall?.[0].queryKey).toEqual([
      "work",
      "restores",
      ["added", "vault"],
    ]);
    expect(state.toast.error).not.toHaveBeenCalled();
    state.vaults = [];
    expect(await update()).toBe("");
    expect(state.useQuery.mock.lastCall?.[0].enabled).toBe(false);
  });

  it("only polls for active restores or a failed lookup, including while the file manager has focus", async () => {
    await render("RUNNING");
    const options = state.useQuery.mock.calls[0]?.[0];
    expect(options.queryKey).toEqual(["work", "restores", ["vault"]]);
    for (const status of [
      "CANCELED",
      "COMPLETE",
      "PARTIAL",
      "FAILED",
      "CLEANUP_NEEDED",
      "UNKNOWN",
    ]) {
      expect(options.refetchInterval({ state: { data: [{ status }] } })).toBe(
        false,
      );
    }
    expect(
      options.refetchInterval({
        state: { data: [{ status: "COMPLETE" }, { status: "CANCELING" }] },
      }),
    ).toBe(1000);
    expect(options.refetchIntervalInBackground).toBe(true);
    expect(options.refetchInterval({ state: { data: [] } })).toBe(false);
    expect(options.refetchInterval({ state: { data: state.data } })).toBe(1000);
    expect(
      options.refetchInterval({ state: { data: [], status: "error" } }),
    ).toBe(3000);
  });

  it("keeps historical issues without new toasts or exposing details outside the active vaults", async () => {
    const markup = await render("PARTIAL");
    expect(markup).toContain("details.PARTIAL");
    expect(state.toast.warning).not.toHaveBeenCalled();
    state.data = state.data.map((row) => ({ ...row, vaultId: "different" }));
    expect(await update()).toBe("");
  });

  it("allows dismissing individual results but never active work, and can hide encrypted details", async () => {
    await render("RUNNING");
    state.data = state.data.map((row) => ({
      ...row,
      destination: undefined,
      label: undefined,
    }));
    const pending = await update();
    expect(pending).not.toContain("openFolder");
    expect(pending).not.toContain("dismissItem");
    expect(pending).not.toContain("clear");
    const complete = await render("COMPLETE");
    expect(complete).toContain("openFolder");
    expect(complete).toContain("dismissItem");
    expect(complete).not.toContain(">clear<");
    const last = state.data[0];
    if (!last) throw new Error("Missing restore");
    state.data = [
      { ...last, id: "active", status: "RUNNING" },
      last,
      { ...last, id: "two" },
    ];
    expect(await update()).toContain(">clear<");
    const rows = view?.container.querySelectorAll("li");
    const dismiss = 'button[aria-label="dismissItem"]';
    expect(rows?.[0]?.querySelector(dismiss)).toBeNull();
    const button = rows?.[2]?.querySelector<HTMLButtonElement>(dismiss);
    if (!button) throw new Error("Missing dismiss button");
    await act(async () => button.click());
    expect(state.mutate).toHaveBeenCalledExactlyOnceWith(["two"]);
  });

  it("shows a retry instead of stale progress if the lookup fails", async () => {
    await render("RUNNING");
    state.isError = true;
    const markup = await render("RUNNING");
    expect(markup).toContain("refresh.failed");
    expect(markup).toContain("refresh.retry");
    expect(markup).not.toContain("status.RUNNING");
    expect(markup).not.toContain("/private/path");
    await render("FAILED");
    expect(state.toast.error).not.toHaveBeenCalled();
    state.isError = false;
    await render("FAILED");
    expect(state.toast.error).toHaveBeenCalledOnce();
  });

  it("shows progress only while running, then a completed status for a confirmed success", async () => {
    const active = await render("RUNNING");
    expect(active).toContain("status.RUNNING");
    expect(active).toContain("50%");
    const completed = await render("COMPLETE", 1);
    expect(completed).toContain("status.COMPLETE");
    expect(completed).not.toContain("100%");
    expect(state.toast.error).not.toHaveBeenCalled();
    expect(state.toast.warning).not.toHaveBeenCalled();
  });

  it("masks restore names and paths while keeping progress, statuses and actions visible", async () => {
    await render("RUNNING");
    const masked = () =>
      Array.from(
        view?.container.querySelectorAll(".ph-mask") ?? [],
        (node) => node.textContent,
      );
    expect(masked()).toEqual([
      "Personal vault",
      "Personal vault",
      "/private/path",
    ]);
    state.data = state.data.map((restore) => ({ ...restore, label: "Home" }));
    expect(await update()).not.toContain("ph-no-capture");
    expect(masked()).toEqual([
      "Home",
      "Home",
      "Personal vault",
      "/private/path",
    ]);
  });

  it("waits for cancellation to finish before notifying", async () => {
    expect(await render("CANCELING")).toContain("status.CANCELING");
    expect(state.toast.info).not.toHaveBeenCalled();
    expect(await render("CANCELED")).toContain("status.CANCELED");
    expect(state.toast.info).toHaveBeenCalledOnce();
    expect(state.toast.error).not.toHaveBeenCalled();
  });

  it("does not replay a failed restore when the sidebar mounts again", async () => {
    await render("RUNNING");
    await render("FAILED");
    expect(state.toast.error).toHaveBeenCalledOnce();
    await view?.rerender(null);
    expect(await update()).toContain("details.FAILED");
    expect(state.toast.error).toHaveBeenCalledOnce();
  });

  it("isolates pending transitions when changing accounts or vaults", async () => {
    await render("RUNNING");
    state.account = "personal";
    state.routeAccount = "personal";
    await render("FAILED");
    expect(state.toast.error).not.toHaveBeenCalled();
    state.account = "work";
    state.routeAccount = "work";
    state.vaults = [{ id: "other", name: "Other" }];
    state.data = state.data.map((restore) => ({
      ...restore,
      vaultId: "other",
    }));
    await update();
    expect(state.toast.error).not.toHaveBeenCalled();
    state.vaults = [{ id: "vault", name: "Personal vault" }];
    await render("FAILED");
    expect(state.toast.error).toHaveBeenCalledOnce();
  });

  it("announces a new failure on the first successful lookup without replaying it on remount", async () => {
    state.isError = true;
    await render("FAILED");
    const historical = state.data[0];
    if (!historical) throw new Error("Missing historical restore");
    state.data = [
      { ...historical, id: "just-finished", startedAt: Date.now() },
      historical,
    ];
    state.isError = false;
    await update();
    expect(state.toast.error).toHaveBeenCalledExactlyOnceWith(
      "status.FAILED",
      expect.objectContaining({ id: "restore-just-finished" }),
    );
    await view?.rerender(null);
    await update();
    expect(state.toast.error).toHaveBeenCalledOnce();
    expect(JSON.stringify(state.toast.error.mock.calls)).not.toContain(
      "/private/path",
    );
  });

  it.each([
    ["FAILED", "error"],
    ["PARTIAL", "warning"],
    ["CLEANUP_NEEDED", "warning"],
    ["UNKNOWN", "warning"],
  ] as const)("shows %s once without announcing success or exposing paths in toasts", async (status, kind) => {
    await render("RUNNING");
    const markup = await render(status);
    expect(markup).toContain(`status.${status}`);
    expect(markup).not.toContain("status.COMPLETE");
    expect(markup).not.toContain("50%");
    await render(status);
    expect(state.toast[kind]).toHaveBeenCalledExactlyOnceWith(
      `status.${status}`,
      {
        description: `details.${status}`,
        id: "restore-batch",
        duration: 8000,
      },
    );
  });
});

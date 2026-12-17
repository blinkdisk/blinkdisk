import { SidebarRestores } from "@desktop/components/sidebar/restores";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type Restore = Awaited<
  ReturnType<typeof window.electron.vault.restore.list>
>[number];

const state = vi.hoisted(() => ({
  account: "work",
  data: [] as Restore[],
  isError: false,
  useQuery: vi.fn(),
  notices: { current: new Set<string>() as Set<string> | null },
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
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useEffect: (run: () => void) => run(),
  useRef: () => state.notices,
}));
vi.mock("@tanstack/react-query", () => ({
  useMutation: () => ({}),
  useQueryClient: () => ({}),
  useQuery: (options: unknown) => {
    state.useQuery(options);
    return { data: state.data, isError: state.isError };
  },
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: "work" }),
}));
vi.mock("@desktop/hooks/queries/use-vault-list", () => ({
  useVaultList: () => ({ data: [{ id: "vault", name: "Personal vault" }] }),
}));
vi.mock("@desktop/hooks/use-app-storage", () => ({
  useAppStorage: () => [state.account],
}));
vi.mock("@blinkdisk/ui/popover", () => ({
  Popover: ({ children }: PropsWithChildren) => children,
  PopoverTrigger: ({ children }: PropsWithChildren) => (
    <button type="button">{children}</button>
  ),
  PopoverContent: ({
    children,
    className,
  }: PropsWithChildren<{ className: string }>) => (
    <aside className={className}>{children}</aside>
  ),
}));
vi.mock("sonner", () => ({ toast: state.toast }));

function render(status: Restore["status"], progress = 0.5) {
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
  return renderToStaticMarkup(<SidebarRestores />);
}

describe("restore notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.account = "work";
    state.isError = false;
    state.notices.current = new Set();
  });

  it("waits for Electron to switch accounts before requesting or showing results", () => {
    state.account = "local";
    expect(render("COMPLETE")).toBe("");
    expect(state.useQuery.mock.calls[0]?.[0].enabled).toBe(false);
    state.account = "work";
    expect(render("COMPLETE")).toContain("status.COMPLETE");
    expect(state.useQuery.mock.calls[1]?.[0].enabled).toBe(true);
  });

  it("only polls for active restores or a failed lookup, including while the file manager has focus", () => {
    render("RUNNING");
    const options = state.useQuery.mock.calls[0]?.[0];
    expect(options.queryKey).toEqual(["work", "restores"]);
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

  it("keeps historical issues without new toasts or exposing details outside the active vaults", () => {
    state.notices.current = null;
    const markup = render("PARTIAL");
    expect(markup).toContain("details.PARTIAL");
    expect(markup).toContain('<aside class="ph-no-capture ph-mask');
    expect(state.toast.warning).not.toHaveBeenCalled();
    state.data = state.data.map((row) => ({ ...row, vaultId: "different" }));
    expect(renderToStaticMarkup(<SidebarRestores />)).toBe("");
  });

  it("allows dismissing individual results but never active work, and can hide encrypted details", () => {
    render("RUNNING");
    state.data = state.data.map((row) => ({
      ...row,
      destination: undefined,
      label: undefined,
    }));
    const pending = renderToStaticMarkup(<SidebarRestores />);
    expect(pending).not.toContain("openFolder");
    expect(pending).not.toContain("dismissItem");
    expect(pending).not.toContain("clear");
    const complete = render("COMPLETE");
    expect(complete).toContain("openFolder");
    expect(complete).toContain("dismissItem");
    expect(complete).not.toContain(">clear<");
    const last = state.data[0];
    if (!last) throw new Error("Missing restore");
    state.data.push({ ...last, id: "two" });
    expect(renderToStaticMarkup(<SidebarRestores />)).toContain(">clear<");
  });

  it("shows a retry instead of stale progress if the lookup fails", () => {
    state.isError = true;
    const markup = render("RUNNING");
    expect(markup).toContain("refresh.failed");
    expect(markup).toContain("refresh.retry");
    expect(markup).not.toContain("status.RUNNING");
    expect(markup).not.toContain("/private/path");
    render("FAILED");
    expect(state.toast.error).not.toHaveBeenCalled();
    state.isError = false;
    render("FAILED");
    expect(state.toast.error).toHaveBeenCalledOnce();
  });

  it("shows progress only while running, then a completed status for a confirmed success", () => {
    const active = render("RUNNING");
    expect(active).toContain("status.RUNNING");
    expect(active).toContain("50%");
    expect(active).toContain("ph-no-capture");
    expect(active).toContain("ph-mask");
    const completed = render("COMPLETE", 1);
    expect(completed).toContain("status.COMPLETE");
    expect(completed).not.toContain("100%");
    expect(state.toast.error).not.toHaveBeenCalled();
    expect(state.toast.warning).not.toHaveBeenCalled();
  });

  it("waits for cancellation to finish before notifying", () => {
    expect(render("CANCELING")).toContain("status.CANCELING");
    expect(state.toast.info).not.toHaveBeenCalled();
    expect(render("CANCELED")).toContain("status.CANCELED");
    expect(state.toast.info).toHaveBeenCalledOnce();
    expect(state.toast.error).not.toHaveBeenCalled();
  });

  it.each([
    ["FAILED", "error"],
    ["PARTIAL", "warning"],
    ["CLEANUP_NEEDED", "warning"],
    ["UNKNOWN", "warning"],
  ] as const)("shows %s once without announcing success or exposing paths in toasts", (status, kind) => {
    const markup = render(status);
    expect(markup).toContain(`status.${status}`);
    expect(markup).not.toContain("status.COMPLETE");
    expect(markup).not.toContain("50%");
    render(status);
    expect(state.toast[kind]).toHaveBeenCalledExactlyOnceWith(
      `status.${status}`,
      {
        description: `details.${status}`,
        id: "restore-batch",
        duration: 8000,
        className: "ph-no-capture ph-mask",
      },
    );
  });
});

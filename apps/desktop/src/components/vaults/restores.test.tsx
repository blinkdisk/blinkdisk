import { VaultRestores } from "@desktop/components/vaults/restores";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type Restore = Awaited<
  ReturnType<typeof window.electron.vault.restore.list>
>[number];

const state = vi.hoisted(() => ({
  data: [] as Restore[],
  isError: false,
  useQuery: vi.fn(),
  notices: { current: new Set<string>() },
  toast: { error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/ui/button", () => ({
  Button: ({ children }: PropsWithChildren) => children,
}));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useEffect: (run: () => void) => run(),
  useRef: () => state.notices,
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown) => {
    state.useQuery(options);
    return { data: state.data, isError: state.isError };
  },
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ vaultId: "vault", sourceId: "source" }),
}));
vi.mock("@desktop/hooks/queries/use-vault-status", () => ({
  useVaultStatus: () => ({ running: true }),
}));
vi.mock("sonner", () => ({ toast: state.toast }));

function render(status: Restore["status"], progress = 0.5) {
  state.data = [
    {
      id: "batch",
      vaultId: "vault",
      sourceId: "source",
      status,
      progress,
      files: 2,
      destination: "/private/path",
    },
  ];
  return renderToStaticMarkup(<VaultRestores />);
}

describe("restore notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.isError = false;
    state.notices.current.clear();
  });

  it("only polls when there are restores or a failed lookup, including while the file manager has focus", () => {
    render("RUNNING");
    const options = state.useQuery.mock.calls[0]?.[0];
    expect(options.refetchIntervalInBackground).toBe(true);
    expect(options.refetchInterval({ state: { data: [] } })).toBe(false);
    expect(options.refetchInterval({ state: { data: state.data } })).toBe(1000);
    expect(
      options.refetchInterval({ state: { data: [], status: "error" } }),
    ).toBe(3000);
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

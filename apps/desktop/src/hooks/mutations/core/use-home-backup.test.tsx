// @vitest-environment jsdom

import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { useHomeBackup } from "@desktop/hooks/mutations/core/use-home-backup";
import { useBackupHealth } from "@desktop/hooks/queries/use-backup-health";
import { getBackupStartCoordinator } from "@desktop/lib/backup-start-latch";
import { mount } from "@desktop/test/mount";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  account: "local",
  findOne: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  capture: vi.fn(),
  toast: { warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: mocks.account }),
}));
vi.mock("@desktop/lib/db", () => ({
  getVaultCollection: () => ({ findOne: mocks.findOne }),
}));
vi.mock("@desktop/lib/vault", () => ({
  vaultApi: (id: string) => ({
    get: () => mocks.get(id),
    post: (...args: unknown[]) => mocks.post(id, ...args),
  }),
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture: mocks.capture }),
}));
vi.mock("sonner", () => ({ toast: mocks.toast }));

let client: QueryClient;
const initiallyOnline = onlineManager.isOnline();
const ids = ["drive", "cloud"];
const source = { host: "laptop", userName: "alex", path: "/documents" };
const idle = { source, status: "IDLE" };
const profile = { localHost: source.host, localUsername: source.userName };
const status = vi.fn();
const os = { hostName: vi.fn(), userName: vi.fn() };

function renderHome(vaultIds = ids) {
  let action!: ReturnType<typeof useHomeBackup>;
  const vaults = vaultIds.map((id) => ({ id })) as ZVaultType[];
  function Probe() {
    const { queries } = useBackupHealth(vaults);
    action = useHomeBackup(vaults, queries);
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
  return action;
}

async function settled() {
  await vi.waitFor(() => expect(client.isMutating()).toBe(0));
}

async function expectHealthUpdateToReleaseStart(id: string) {
  const coordinator = getBackupStartCoordinator(id);
  const vaults = [{ id }] as ZVaultType[];
  function Probe() {
    const { queries } = useBackupHealth(vaults, { watch: false });
    useHomeBackup(vaults, queries);
    return null;
  }
  const home = () => (
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>
  );
  const { rerender } = await mount(home());
  expect(coordinator.get()).toBe(true);
  mocks.get.mockResolvedValue({
    data: { ...profile, sources: [{ ...idle, status: "PENDING" }] },
  });
  await act(async () => {
    await client.refetchQueries({ type: "active" });
  });
  await rerender(home());
  expect(coordinator.get()).toBe(false);
}

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnMount: false } },
  });
  vi.resetAllMocks();
  mocks.account = "local";
  mocks.findOne.mockReturnValue({ status: "ACTIVE" });
  status.mockResolvedValue({ status: "RUNNING" });
  mocks.get.mockResolvedValue({ data: { ...profile, sources: [idle] } });
  mocks.post.mockResolvedValue({
    data: { sources: { "alex@laptop:/documents": { success: true } } },
  });
  window.location.hash = "#/local";
  vi.stubGlobal("electron", {
    vault: { status },
    os,
    store: {
      get: (key: string) => (key === "currentAccountId" ? mocks.account : true),
    },
  });
});

afterEach(() => {
  for (const id of ids) getBackupStartCoordinator(id).release();
  client.clear();
  onlineManager.setOnline(initiallyOnline);
  vi.unstubAllGlobals();
});

describe("Back up all from Home", () => {
  const paused = {
    source: { ...source, path: "/music" },
    status: "PAUSED",
    policyPaused: true,
  };
  it("starts only eligible backups, skipping paused sources and whole paused vaults", async () => {
    mocks.get
      .mockResolvedValueOnce({ data: { ...profile, sources: [paused, idle] } })
      .mockResolvedValueOnce({ data: { ...profile, sources: [paused] } });

    renderHome().backUpAll();
    await settled();
    expect(mocks.post).toHaveBeenCalledOnce();
    expect(mocks.post.mock.calls[0]?.[0]).toBe("drive");
    expect(mocks.capture).toHaveBeenCalledExactlyOnceWith("backup_start", {
      vaultId: "drive",
      scope: "all",
    });
    expect(mocks.toast.error).not.toHaveBeenCalled();
    expect(mocks.toast.warning).not.toHaveBeenCalled();
    expect(mocks.toast.info).not.toHaveBeenCalled();
    expect(getBackupStartCoordinator("cloud").get()).toBe(false);
    expect(renderHome().hasSources).toBe(true);
    await expectHealthUpdateToReleaseStart("drive");
  });

  it("never tries an upload when the last eligible source was paused in Policies", async () => {
    mocks.get.mockResolvedValue({
      data: { ...profile, sources: [{ ...paused, status: "IDLE" }] },
    });
    renderHome().backUpAll();
    await settled();
    expect(mocks.post).not.toHaveBeenCalled();
    expect(mocks.capture).not.toHaveBeenCalled();
    expect(mocks.toast.error).not.toHaveBeenCalled();
    expect(mocks.toast.info).toHaveBeenCalledWith("error:BACKUPS_PAUSED.title");
    expect(renderHome()).toMatchObject({ hasSources: false, isBusy: false });
  });

  it("recognizes a source the core skipped because a policy changed during upload", async () => {
    mocks.get
      .mockResolvedValueOnce({
        data: {
          ...profile,
          sources: [idle, { source: paused.source, status: "IDLE" }],
        },
      })
      .mockResolvedValueOnce({ data: { ...profile, sources: [idle, paused] } });
    renderHome(["drive"]).backUpAll();
    await settled();
    expect(mocks.post).toHaveBeenCalledOnce();
    expect(mocks.capture).toHaveBeenCalledOnce();
    expect(mocks.toast.error).not.toHaveBeenCalled();
    expect(mocks.toast.warning).not.toHaveBeenCalled();
    expect(mocks.toast.info).not.toHaveBeenCalled();
  });

  it("reports a concurrent pause without claiming the vault is unavailable", async () => {
    mocks.get.mockResolvedValueOnce({
      data: { ...profile, sources: [{ source, status: "PAUSED" }] },
    });
    mocks.post.mockRejectedValueOnce({ code: "BACKUPS_PAUSED" });
    renderHome().backUpAll();
    await settled();
    expect(mocks.post).toHaveBeenCalledOnce();
    expect(mocks.capture).not.toHaveBeenCalled();
    expect(mocks.toast.error).not.toHaveBeenCalled();
    expect(mocks.toast.info).toHaveBeenCalledWith("error:BACKUPS_PAUSED.title");
    expect(getBackupStartCoordinator("cloud").get()).toBe(false);
  });

  it("uses each vault’s own host and user, including offline, and ignores repeated clicks", async () => {
    onlineManager.setOnline(false);
    mocks.get.mockResolvedValueOnce({
      data: {
        localHost: "studio",
        localUsername: "sam",
        sources: [
          {
            source: { ...source, host: "studio", userName: "sam" },
            status: "IDLE",
          },
        ],
      },
    });
    mocks.post.mockResolvedValueOnce({
      data: { sources: { "sam@studio:/documents": { success: true } } },
    });

    const home = renderHome();
    home.backUpAll();
    home.backUpAll();
    renderHome().backUpAll();
    await settled();

    expect(mocks.post.mock.calls).toEqual([
      [
        "drive",
        "/api/v1/sources/upload",
        {},
        { params: { host: "studio", userName: "sam" } },
      ],
      [
        "cloud",
        "/api/v1/sources/upload",
        {},
        { params: { host: "laptop", userName: "alex" } },
      ],
    ]);
    expect(mocks.capture.mock.calls).toEqual(
      ids.map((vaultId) => ["backup_start", { vaultId, scope: "all" }]),
    );
    expect(mocks.toast.warning).not.toHaveBeenCalled();
    expect(getBackupStartCoordinator("drive").get()).toBe(true);
    expect(renderHome().isBusy).toBe(true);
  });

  it("excludes remote, read-only and other-user sources and ignores empty vaults", async () => {
    mocks.get
      .mockResolvedValueOnce({
        data: {
          ...profile,
          sources: [
            { ...idle, source: { ...source, host: "elsewhere" } },
            { ...idle, source: { ...source, userName: "other" } },
            { ...idle, status: "REMOTE" },
          ],
        },
      })
      .mockResolvedValueOnce({ data: { ...profile, sources: [] } });
    renderHome().backUpAll();
    await settled();
    expect(mocks.post).not.toHaveBeenCalled();
    expect(mocks.toast.info).toHaveBeenCalledWith("noLocalSources");
    expect(renderHome().hasSources).toBe(false);
  });

  it.each([
    "PENDING",
    "UPLOADING",
    "PAUSED",
  ])("doesn’t enqueue another run for a newly %s source", async (state) => {
    mocks.get.mockResolvedValueOnce({
      data: { ...profile, sources: [{ ...idle, status: state }] },
    });
    renderHome().backUpAll();
    await settled();
    expect(mocks.post).toHaveBeenCalledOnce();
    expect(mocks.post.mock.calls[0]?.[0]).toBe("cloud");
    expect(mocks.toast.info).not.toHaveBeenCalled();
  });

  it("reports busy if no vault could start because all backups are running", async () => {
    mocks.get.mockResolvedValue({
      data: { ...profile, sources: [{ ...idle, status: "UPLOADING" }] },
    });
    renderHome().backUpAll();
    await settled();
    expect(mocks.post).not.toHaveBeenCalled();
    expect(mocks.toast.info).toHaveBeenCalledWith("busy");
  });

  it("keeps the rest running when one vault disconnects and reports incomplete acceptance", async () => {
    status.mockResolvedValueOnce({ status: "SETUP" });
    mocks.get.mockResolvedValueOnce({
      data: {
        ...profile,
        sources: [idle, { ...idle, source: { ...source, path: "/music" } }],
      },
    });
    renderHome().backUpAll();
    await settled();
    expect(mocks.get.mock.calls).toEqual([["cloud"], ["cloud"]]);
    expect(mocks.post).toHaveBeenCalledOnce();
    expect(mocks.toast.warning).toHaveBeenCalledWith("partial");
    expect(mocks.toast.error).not.toHaveBeenCalled();
    await expectHealthUpdateToReleaseStart("cloud");
  });

  it("fills only missing profile fields using the matching vault's OS overrides", async () => {
    os.hostName.mockImplementation((id) =>
      id === "drive" ? source.host : "other",
    );
    os.userName.mockImplementation((id) =>
      id === "cloud" ? source.userName : "other",
    );
    mocks.get.mockImplementation(async (id) => ({
      data: {
        ...(id === "drive"
          ? { localUsername: source.userName }
          : { localHost: source.host }),
        sources: [idle],
      },
    }));
    renderHome().backUpAll();
    await settled();
    expect(os.hostName).toHaveBeenCalledExactlyOnceWith("drive");
    expect(os.userName).toHaveBeenCalledExactlyOnceWith("cloud");
    expect(mocks.post.mock.calls).toEqual(
      ids.map((id) => [
        id,
        "/api/v1/sources/upload",
        {},
        { params: { host: source.host, userName: source.userName } },
      ]),
    );
  });

  it("never sends an unfiltered upload when neither the core nor Electron can determine the local profile", async () => {
    mocks.get.mockResolvedValue({ data: { sources: [idle] } });
    renderHome().backUpAll();
    await settled();
    expect(mocks.post).not.toHaveBeenCalled();
    expect(mocks.toast.error).toHaveBeenCalledWith("failed");
  });

  it("releases the start lock after a rejected request and doesn’t emit success telemetry", async () => {
    mocks.post.mockRejectedValueOnce(new Error("offline"));
    mocks.post.mockResolvedValueOnce({ data: { sources: {} } });
    renderHome().backUpAll();
    await settled();
    expect(mocks.toast.error).toHaveBeenCalledWith("failed");
    expect(mocks.capture).not.toHaveBeenCalled();
    expect(renderHome().isBusy).toBe(false);
  });

  it("rejects a stale click if the account or vault changes during the health check", async () => {
    mocks.findOne
      .mockReturnValueOnce({ status: "ACTIVE" })
      .mockReturnValueOnce(undefined);
    renderHome(["drive"]).backUpAll();
    await settled();
    expect(mocks.post).not.toHaveBeenCalled();
    mocks.toast.error.mockClear();
    mocks.get.mockImplementationOnce(async () => {
      window.location.hash = "#/another-account";
      return { data: { ...profile, sources: [idle] } };
    });
    renderHome(["cloud"]).backUpAll();
    await settled();
    expect(mocks.post).not.toHaveBeenCalled();
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });
});

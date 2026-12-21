// @vitest-environment jsdom

import {
  useChangeMaintenance,
  useVaultMaintenance,
} from "@desktop/hooks/queries/core/use-vault-maintenance";
import { maintenanceErrorKey, maintenancePath } from "@desktop/lib/maintenance";
import { mount } from "@desktop/test/mount";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }));
vi.mock("@desktop/lib/vault", () => ({ vaultApi: () => api }));
vi.mock("@desktop/hooks/queries/use-vault-status", () => ({
  useVaultStatus: () => ({ running: true }),
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: "local", vaultId: "drive" }),
}));

describe("changing maintenance settings", () => {
  const handoff = {
    revision: "abc",
    mode: "manual",
    deviceId: "home",
    confirm: true,
  } as const;
  const task = { id: "14", kind: "Maintenance" };
  const onError = vi.fn();
  let client: QueryClient;
  let change: ReturnType<typeof useChangeMaintenance>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    api.put.mockResolvedValue({ data: { taskId: task.id } });
    client = new QueryClient();
    function Probe() {
      change = useChangeMaintenance(onError);
      return null;
    }
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });

  afterEach(() => {
    client.clear();
    vi.useRealTimers();
  });

  it("checks data without assigning a computer or starting maintenance", async () => {
    api.post.mockResolvedValue({ data: { taskId: task.id } });
    api.get.mockResolvedValue({ data: { ...task, status: "SUCCESS" } });
    await change.mutateAsync("verify");
    expect(api.post).toHaveBeenCalledExactlyOnceWith(
      `${maintenancePath}/verify`,
      {},
    );
    expect(api.get).toHaveBeenCalledExactlyOnceWith("/api/v1/tasks/14");
    expect(api.put).not.toHaveBeenCalled();
  });

  it("keeps the verification visible when reopening settings", async () => {
    api.get.mockResolvedValue({ data: { ...task, status: "RUNNING" } });
    const done = change.mutateAsync(handoff);
    await vi.advanceTimersByTimeAsync(1000);
    function Panel() {
      return useChangeMaintenance(onError).checking ? "checking" : "ready";
    }
    const { container } = await mount(
      <QueryClientProvider client={client}>
        <Panel />
      </QueryClientProvider>,
    );
    expect(container.textContent).toBe("checking");
    api.get.mockResolvedValue({ data: { ...task, status: "SUCCESS" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
      await done;
    });
    expect(container.textContent).toBe("ready");
  });

  it("refreshes indexes on open and after a remote run, not on each busy poll", async () => {
    const data = {
      revision: "abc",
      mode: "automatic",
      owner: "alex@pc",
      localId: "home",
      devices: [],
      thisComputer: false,
      eligible: true,
      coordinated: true,
      overdue: false,
      legacy: false,
      imported: false,
      running: false,
      busy: true,
      failed: false,
      attention: false,
      full: { enabled: true, seconds: 86400 },
      quick: { enabled: true, seconds: 3600 },
    };
    api.get.mockResolvedValue({ data });
    function Panel() {
      useVaultMaintenance(true);
      return null;
    }
    await mount(
      <QueryClientProvider client={client}>
        <Panel />
      </QueryClientProvider>,
    );
    const refreshes = () =>
      api.get.mock.calls.map(([, opts]) => opts.params.refresh);
    expect(refreshes()).toEqual([true]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20050);
    });
    expect(refreshes()).toEqual([true, undefined, undefined]);
    api.get.mockResolvedValue({ data: { ...data, busy: false } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10050);
    });
    expect(refreshes()).toEqual([true, undefined, undefined, undefined, true]);
  });

  it("waits for verification beyond the request timeout without repeating the handoff", async () => {
    api.get.mockResolvedValue({ data: { ...task, status: "RUNNING" } });
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const done = change.mutateAsync(handoff);
    await vi.advanceTimersByTimeAsync(121_000);
    expect(api.put).toHaveBeenCalledExactlyOnceWith(maintenancePath, handoff, {
      params: { async: true },
    });
    expect(invalidate).not.toHaveBeenCalled();
    expect(api.get).toHaveBeenLastCalledWith("/api/v1/tasks/14");
    api.get.mockResolvedValue({ data: { ...task, status: "SUCCESS" } });
    await vi.advanceTimersByTimeAsync(1000);
    await done;
    expect(invalidate).toHaveBeenCalledOnce();
    expect(onError).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...task, status: "FAILED", errorMessage: "MAINTENANCE_INDEX" }, "index"],
    [{ ...task, status: "CANCELED" }, "unconfirmed"],
    [{ ...task, status: "SUCCESS", kind: "Snapshot" }, "unconfirmed"],
    [{ ...task, status: "SUCCESS", id: "1" }, "unconfirmed"],
  ] as const)("reports a failed or lost verification %o", async (data, reason) => {
    api.get.mockResolvedValue({ data });
    await expect(change.mutateAsync(handoff)).rejects.toBeInstanceOf(Error);
    expect(maintenanceErrorKey(onError.mock.calls[0]?.[0])).toBe(reason);
    expect(api.put).toHaveBeenCalledOnce();
  });

  it("accepts a synchronous core and does not poll schedule edits or manual starts", async () => {
    api.put.mockResolvedValue({ data: {} });
    await change.mutateAsync(handoff);
    const edit = { revision: "abc", full: { enabled: true, seconds: 86400 } };
    await change.mutateAsync(edit);
    expect(api.put).toHaveBeenLastCalledWith(maintenancePath, edit);
    await change.mutateAsync("run");
    expect(api.post).toHaveBeenCalledExactlyOnceWith(
      `${maintenancePath}/run`,
      {},
    );
    expect(api.get).not.toHaveBeenCalled();
  });
});

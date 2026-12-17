// @vitest-environment jsdom

import { usePolicy } from "@desktop/hooks/queries/core/use-policy";
import { usePolicyTree } from "@desktop/hooks/queries/core/use-policy-tree";
import { convertPolicyToCore, emptyPolicy } from "@desktop/lib/policy";
import { mount } from "@desktop/test/mount";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act } from "react";

const core = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@desktop/lib/vault", () => ({ vaultApi: () => core }));
vi.mock("@desktop/hooks/queries/use-vault-status", () => ({
  useVaultStatus: () => ({ running: true }),
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({
    accountId: "local",
    vaultId: "drive",
    sourceId: "alex@laptop:/documents",
  }),
}));

const source = { host: "laptop", userName: "alex", path: "/documents" };
let client: QueryClient;
const online = onlineManager.isOnline();

beforeEach(() => {
  vi.useFakeTimers();
  onlineManager.setOnline(false);
  core.get.mockReset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  client.clear();
  onlineManager.setOnline(online);
  vi.useRealTimers();
});

async function flushQueries() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10);
  });
}

it("combines drafts and unfiltered sources in the offline policy tree", async () => {
  const draft = { target: source, draft: true };
  const other = { source: { ...source, host: "workstation", path: "/photos" } };
  core.get.mockImplementation(async (path) => ({
    data:
      path === "/api/v1/sources" ? { sources: [other] } : { policies: [draft] },
  }));
  let tree: ReturnType<typeof usePolicyTree>["data"] = null;
  function Probe() {
    tree = usePolicyTree().data;
    return null;
  }
  await mount(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
  await flushQueries();

  expect(core.get).toHaveBeenCalledWith("/api/v1/policies", {
    params: { includeDrafts: true },
  });
  expect(core.get).toHaveBeenCalledWith("/api/v1/sources", {
    params: undefined,
  });
  expect(tree).toMatchObject({
    id: "GLOBAL",
    children: [
      {
        id: "HOST:laptop",
        children: [
          {
            id: "USER:laptop:alex",
            children: [{ id: "DRAFT_SOURCE:laptop:alex:/documents" }],
          },
        ],
      },
      {
        id: "HOST:workstation",
        children: [
          {
            id: "USER:workstation:alex",
            children: [{ id: "SOURCE:workstation:alex:/photos" }],
          },
        ],
      },
    ],
  });
});

it("restarts in-flight tree and target reads when a remote pause arrives", async () => {
  let finish!: () => void;
  const initial = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let paused = false;
  core.get.mockImplementation(async (path) => {
    if (path === "/api/v1/sources")
      return { data: { sources: [{ source, policyPaused: paused }] } };
    const policy = { ...convertPolicyToCore(emptyPolicy), paused };
    if (!paused) await initial;
    return {
      data:
        path === "/api/v1/policies"
          ? { policies: [{ target: {}, policy }] }
          : policy,
    };
  });
  function Probe() {
    const tree = usePolicyTree();
    const target = usePolicy({ kind: "GLOBAL" });
    return (
      <span>
        {tree.data?.pausedHere && target.data?.pausedHere ? "paused" : "active"}
      </span>
    );
  }
  const { container } = await mount(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
  await flushQueries();
  expect(client.isFetching({ queryKey: ["local", "policy"] })).toBe(2);
  paused = true;
  await client.refetchQueries({ queryKey: ["local", "source"] });
  await flushQueries();
  await flushQueries();
  expect(container.textContent).toBe("paused");
  finish();
  await flushQueries();
  expect(container.textContent).toBe("paused");
});

it("refreshes the pause scope even when the same sources stay paused", async () => {
  let global = true;
  core.get.mockImplementation(async (path) => {
    if (path === "/api/v1/sources")
      return { data: { sources: [{ source, policyPaused: true }] } };
    const policy = { ...convertPolicyToCore(emptyPolicy), paused: global };
    if (path === "/api/v1/policies")
      return {
        data: {
          policies: [
            { target: {}, policy },
            { target: { host: source.host }, policy: { paused: !global } },
          ],
        },
      };
    return { data: policy };
  });
  function Probe() {
    const { data: tree } = usePolicyTree();
    const { data: target } = usePolicy({ kind: "GLOBAL" });
    return (
      <span>
        {tree?.pausedHere && "vault"}
        {tree?.children[0]?.pausedHere && "host"}
        {target?.pausedHere && " current"}
      </span>
    );
  }
  const { container } = await mount(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
  await flushQueries();
  expect(container.textContent).toBe("vault current");
  global = false;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(15_000);
  });
  await flushQueries();
  expect(container.textContent).toBe("host");
});

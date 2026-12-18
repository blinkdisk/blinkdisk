import { useSpace } from "@desktop/hooks/queries/use-space";
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const state = vi.hoisted(() => ({
  accountId: "accountA",
  lookup: vi.fn(),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: state.accountId, isOnlineAccount: true }),
}));
vi.mock("@desktop/lib/trpc", () => ({
  createTrpcClient: (id: string) => ({
    cloudblink: { space: { query: () => state.lookup(id) } },
  }),
}));

beforeEach(() => {
  state.accountId = "accountA";
  state.lookup.mockReset();
});

it("stops automatic retries for an unreadable session and recovers after sign-in", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  const queryKey = ["accountA", "space"];
  state.lookup
    .mockRejectedValueOnce({ data: { code: "ACCOUNT_SESSION_UNAVAILABLE" } })
    .mockResolvedValue({ owner: "accountA" });
  function Probe() {
    useSpace();
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
  const query = client.getQueryCache().find({ queryKey });
  if (!query) throw new Error("Missing storage query");
  const observer = new QueryObserver(client, { ...query.options, queryKey });
  const stop = observer.subscribe(() => {});
  try {
    await vi.waitFor(() => expect(query.state.status).toBe("error"));
    expect(state.lookup).toHaveBeenCalledOnce();
    await client.invalidateQueries({ queryKey });
    expect(client.getQueryData(queryKey)).toEqual({ owner: "accountA" });
  } finally {
    stop();
    client.clear();
  }
});

it("refreshes an invalidated trial on return and retains its query's account during a later switch", async () => {
  const client = new QueryClient();
  const queryKey = ["accountA", "space"];
  client.setQueryData(queryKey, null);
  state.lookup.mockImplementation(async (id) => ({ owner: id }));
  function Probe() {
    useSpace();
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
  const query = client.getQueryCache().find({ queryKey });
  if (!query) throw new Error("Missing storage query");

  const observer = new QueryObserver(client, { ...query.options, queryKey });
  const first = observer.subscribe(() => {});
  first();
  expect(state.lookup).not.toHaveBeenCalled();
  await client.invalidateQueries({ queryKey, refetchType: "none" });
  expect(state.lookup).not.toHaveBeenCalled();
  const stop = observer.subscribe(() => {});
  try {
    await vi.waitFor(() => {
      expect(client.getQueryData(queryKey)).toEqual({ owner: "accountA" });
    });
    state.accountId = "accountB";
    await observer.refetch();
    expect(state.lookup.mock.calls).toEqual([["accountA"], ["accountA"]]);
    expect(client.getQueryData(queryKey)).toEqual({ owner: "accountA" });
  } finally {
    stop();
    client.clear();
  }
});

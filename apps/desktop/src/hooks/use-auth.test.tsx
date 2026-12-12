import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useAccountList } from "@desktop/hooks/queries/use-account-list";
import { useCreateVaultDialog } from "@desktop/hooks/state/use-create-vault-dialog";
import { useSignOutDialog } from "@desktop/hooks/state/use-sign-out-dialog";
import { useAuth } from "@desktop/hooks/use-auth";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

type Stored = {
  active: boolean;
  data?: { id: string; name: string; email: string };
};
const state = vi.hoisted(() => ({
  accounts: {} as Record<string, Stored>,
  ready: vi.fn(),
  navigate: vi.fn(),
  logout: vi.fn(),
  setAuthenticated: vi.fn(),
  set: vi.fn(),
  reset: vi.fn(),
  identify: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => state.navigate,
  useParams: () => ({ accountId: "first" }),
}));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ reset: state.reset, identify: state.identify }),
}));
vi.mock("@desktop/hooks/use-app-storage", () => ({
  useAppStorage: (key: string) =>
    key === "accounts" ? [state.accounts] : [true, state.setAuthenticated],
}));
vi.mock("@desktop/lib/db", () => ({
  getVaultCollection: () => ({
    isReady: state.ready,
    find: () => ({ fetch: () => [{}] }),
  }),
}));

function renderAuth() {
  const client = new QueryClient();
  let auth!: ReturnType<typeof useAuth>;
  let list!: ReturnType<typeof useAccountList>;
  let create!: ReturnType<typeof useCreateVaultDialog>;
  let signOut!: ReturnType<typeof useSignOutDialog>;
  function Capture() {
    auth = useAuth();
    list = useAccountList();
    create = useCreateVaultDialog();
    signOut = useSignOutDialog();
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Capture />
    </QueryClientProvider>,
  );
  return { auth, client, list, create, signOut };
}

describe("desktop account changes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    state.accounts = { first: { active: true }, second: { active: true } };
    state.logout.mockImplementation(async (id: string) => {
      state.accounts[id] = { active: false };
      return { revoked: true };
    });
    vi.stubGlobal("window", {
      electron: {
        auth: { logout: state.logout },
        store: {
          set: state.set,
          get: (key: string) => state.accounts[key.split(".")[1] ?? ""]?.active,
        },
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("does not display another user's cached name or email", () => {
    state.accounts.second = {
      active: true,
      data: { id: "other", name: "Unrelated", email: "other@example.com" },
    };
    const { list } = renderAuth();
    expect(
      list.accounts.find((account) => account.id === "second"),
    ).toMatchObject({
      name: undefined,
      email: undefined,
    });
  });

  it("prevents a slow switch from replacing a newer Guest choice", async () => {
    let finish!: () => void;
    state.ready.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const { auth } = renderAuth();
    const slow = auth.selectAccount("second");
    await vi.waitFor(() => expect(state.ready).toHaveBeenCalledOnce());
    await auth.selectAccount(LOCAL_ACCOUNT_ID);
    finish();
    expect(await slow).toBe(false);
    expect(state.set).toHaveBeenCalledExactlyOnceWith(
      "currentAccountId",
      LOCAL_ACCOUNT_ID,
    );
    expect(state.identify).not.toHaveBeenCalled();
    expect(state.reset).toHaveBeenCalledOnce();
    expect(state.navigate).toHaveBeenLastCalledWith({
      to: "/$accountId",
      params: { accountId: LOCAL_ACCOUNT_ID },
      replace: true,
    });
  });

  it("does not open a saved account that has since been disconnected", async () => {
    const { auth } = renderAuth();
    state.accounts.second = { active: false };
    await expect(auth.selectAccount("second")).rejects.toThrow(
      "Account signed out",
    );
    expect(state.set).not.toHaveBeenCalled();
    expect(state.identify).not.toHaveBeenCalled();
    expect(state.navigate).toHaveBeenLastCalledWith({
      to: "/$accountId",
      params: { accountId: "first" },
      replace: true,
    });
  });

  it("restores the prior account and clears prompts after a failed final navigation", async () => {
    const { auth } = renderAuth();
    state.navigate
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("route failed"));
    await expect(
      auth.selectAccount("second", { promptVault: true }),
    ).rejects.toThrow("route failed");
    expect(state.set).toHaveBeenLastCalledWith("currentAccountId", "first");
    expect(state.identify).toHaveBeenLastCalledWith("first");
    expect(state.navigate).toHaveBeenLastCalledWith({
      to: "/$accountId",
      params: { accountId: "first" },
      replace: true,
    });
    expect(renderAuth().create.isOpen).toBe(false);
  });

  it("does not override a newer Guest choice when an old logout finishes", async () => {
    let finish!: () => void;
    state.logout.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ revoked: false });
        }),
    );
    const { auth, client } = renderAuth();
    client.setQueryData(["first", "space"], { capacity: 42 });
    const leaving = auth.logout();
    await auth.selectAccount(LOCAL_ACCOUNT_ID);
    finish();
    await leaving;
    expect(state.set).toHaveBeenCalledExactlyOnceWith(
      "currentAccountId",
      LOCAL_ACCOUNT_ID,
    );
    expect(state.identify).not.toHaveBeenCalled();
    expect(client.getQueryData(["first", "space"])).toBeUndefined();
  });

  it("does not carry a sign-out confirmation to a newly selected account", async () => {
    const { auth, signOut } = renderAuth();
    signOut.openSignOutDialog();
    expect(renderAuth().signOut.isOpen).toBe(true);
    await auth.selectAccount("second");
    expect(renderAuth().signOut.isOpen).toBe(false);
  });

  it("forgets only the signed-out account and waits for the remaining one", async () => {
    const { auth, client } = renderAuth();
    const cache = client.getMutationCache();
    for (const id of ["first", "second"]) {
      client.setQueryData(["account", id], { id });
      client.setQueryData([id, "space"], { capacity: 42 });
      cache.build(client, { mutationKey: ["account", id, "details"] });
    }

    await expect(auth.logout()).resolves.toEqual({
      revoked: true,
      switchFailed: false,
    });
    expect(state.identify).toHaveBeenCalledExactlyOnceWith("second");
    expect(state.navigate).toHaveBeenLastCalledWith({
      to: "/$accountId",
      params: { accountId: "second" },
      replace: true,
    });
    expect(state.setAuthenticated).not.toHaveBeenCalled();
    expect(client.getQueryData(["account", "first"])).toBeUndefined();
    expect(client.getQueryData(["first", "space"])).toBeUndefined();
    expect(client.getQueryData(["account", "second"])).toEqual({
      id: "second",
    });
    expect(client.getQueryData(["second", "space"])).toEqual({ capacity: 42 });
    expect(cache.getAll().map((item) => item.options.mutationKey)).toEqual([
      ["account", "second", "details"],
    ]);
  });

  it("returns to Guest after a local-only logout of the last account", async () => {
    state.accounts = { first: { active: true } };
    state.logout.mockResolvedValueOnce({ revoked: false });
    const { auth } = renderAuth();
    await expect(auth.logout()).resolves.toEqual({
      revoked: false,
      switchFailed: false,
    });
    expect(state.setAuthenticated).toHaveBeenCalledWith(false);
    expect(state.set).toHaveBeenCalledWith(
      "currentAccountId",
      LOCAL_ACCOUNT_ID,
    );
    expect(state.reset).toHaveBeenCalledOnce();
    expect(state.identify).not.toHaveBeenCalled();
  });

  it("leaves the current page and account intact on an IPC failure", async () => {
    const { auth, client } = renderAuth();
    state.logout.mockRejectedValueOnce(new Error("IPC failed"));
    client.setQueryData(["first", "space"], { capacity: 42 });
    await expect(auth.logout()).rejects.toThrow("IPC failed");
    expect(state.navigate).not.toHaveBeenCalled();
    expect(client.getQueryData(["first", "space"])).toEqual({ capacity: 42 });
  });
});

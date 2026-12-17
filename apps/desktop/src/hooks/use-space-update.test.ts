const mocks = vi.hoisted(() => ({
  findOne: vi.fn(),
  listen: vi.fn(),
  setQueryData: vi.fn(),
}));
vi.mock("@desktop/hooks/use-query-key", () => ({
  useQueryKey: () => ({
    accountId: "alex",
    queryKeys: { space: ["alex", "space"] },
  }),
}));
vi.mock("@desktop/lib/db", () => ({
  getVaultCollection: (accountId: string) => {
    expect(accountId).toBe("alex");
    return { findOne: mocks.findOne };
  },
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ setQueryData: mocks.setQueryData }),
}));
vi.mock("react", () => ({ useEffect: (fn: () => void) => fn() }));

import { useSpaceUpdate } from "@desktop/hooks/use-space-update";

describe("CloudBlink usage updates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("window", { electron: { space: { update: mocks.listen } } });
    useSpaceUpdate();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("ignores another account’s vaults and custom storage", () => {
    const receive = mocks.listen.mock.calls[0]?.[0];
    mocks.findOne
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce({ provider: "EXTERNAL_DRIVE" });
    for (const vaultId of ["other", "drive"]) {
      receive({ vaultId, space: { capacity: 100, used: 10 } });
      expect(mocks.findOne).toHaveBeenCalledWith({
        id: vaultId,
        status: "ACTIVE",
      });
    }
    expect(mocks.setQueryData).not.toHaveBeenCalled();
  });

  it("updates the active account and preserves its other plan details", () => {
    mocks.findOne.mockReturnValueOnce({ provider: "CLOUDBLINK" });
    mocks.listen.mock.calls[0]?.[0]({
      vaultId: "cloud",
      space: { capacity: 200, used: 20 },
    });
    const [key, merge] = mocks.setQueryData.mock.calls[0] ?? [];
    expect(key).toEqual(["alex", "space"]);
    expect(merge({ capacity: 100, used: 10, trialEndsAt: null })).toEqual({
      capacity: 200,
      used: 20,
      trialEndsAt: null,
    });
  });
});

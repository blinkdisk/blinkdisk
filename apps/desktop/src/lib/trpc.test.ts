import { ACCOUNT_ID_HEADER } from "@blinkdisk/constants/header";
import { createTrpcClient, getAccountIdFromHash } from "@desktop/lib/trpc";

const link = vi.hoisted(() =>
  vi.fn((_options: { headers: () => Record<string, string> }) => ({})),
);
vi.mock("@trpc/client", () => ({
  httpBatchLink: link,
  createTRPCProxyClient: vi.fn(),
}));

it("keeps every batch on its original account even if its headers are read after a switch", () => {
  vi.stubGlobal("window", { location: { hash: "#/onboarding/accountA" } });
  try {
    createTrpcClient("accountA");
    const pinned = link.mock.calls.at(-1)?.[0].headers;
    createTrpcClient();
    const current = link.mock.calls.at(-1)?.[0].headers;
    window.location.hash = "#/accountB";
    expect(pinned?.()).toEqual({ [ACCOUNT_ID_HEADER]: "accountA" });
    expect(current?.()).toEqual({ [ACCOUNT_ID_HEADER]: "accountB" });
  } finally {
    vi.unstubAllGlobals();
  }
});

describe("getAccountIdFromHash", () => {
  it("reads the account from app routes", () => {
    expect(getAccountIdFromHash("#/acct_1")).toBe("acct_1");
    expect(getAccountIdFromHash("#/acct_1/vlt_1/settings")).toBe("acct_1");
  });

  it("reads the account from onboarding routes", () => {
    expect(getAccountIdFromHash("#/onboarding/acct_1")).toBe("acct_1");
    expect(getAccountIdFromHash("#/onboarding/acct_1/vlt_1")).toBe("acct_1");
  });

  it("ignores search params", () => {
    expect(getAccountIdFromHash("#/acct_1?tab=billing")).toBe("acct_1");
    expect(getAccountIdFromHash("#/onboarding/acct_1?step=2")).toBe("acct_1");
  });

  it("returns undefined without an account", () => {
    expect(getAccountIdFromHash("")).toBeUndefined();
    expect(getAccountIdFromHash("#/")).toBeUndefined();
    expect(getAccountIdFromHash("#/onboarding")).toBeUndefined();
    expect(getAccountIdFromHash("#/onboarding?step=2")).toBeUndefined();
    expect(getAccountIdFromHash("#/?step=2")).toBeUndefined();
  });
});

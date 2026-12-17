// @vitest-environment jsdom

import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useDeeplinkListener } from "@desktop/hooks/use-deeplink-listener";
import { useSubscriptionWatch } from "@desktop/hooks/use-subscription-watch";
import { mount } from "@desktop/test/mount";

type Subscription = { priceId: string; status: string };
const state = vi.hoisted(() => ({
  accountId: "acc" as string | undefined,
  subscription: undefined as Subscription | null | undefined,
  onOpen:
    vi.fn<(_callback: (event: { event: string }) => void) => () => void>(),
  unsubscribe: vi.fn(),
  queryClient: { invalidateQueries: vi.fn() },
  setIsOpen: vi.fn(),
  success: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: state.accountId }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => state.queryClient,
}));
vi.mock("@desktop/routes/__root", () => ({ queryClient: state.queryClient }));
vi.mock("@desktop/hooks/queries/use-subscription", () => ({
  useSubscription: () => ({ data: state.subscription }),
}));
vi.mock("@desktop/hooks/state/use-upgrade-dialog", () => ({
  useUpgradeDialog: () => ({ setIsOpen: state.setIsOpen }),
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("sonner", () => ({ toast: { success: state.success } }));

function Listener() {
  useDeeplinkListener();
  useSubscriptionWatch();
  return null;
}

describe("CloudBlink subscription confirmation", () => {
  const active = { priceId: "monthly", status: "ACTIVE" };

  beforeEach(() => {
    vi.clearAllMocks();
    state.accountId = "acc";
    state.subscription = undefined;
    state.onOpen.mockReturnValue(state.unsubscribe);
    vi.stubGlobal("electron", { deeplink: { onOpen: state.onOpen } });
  });

  it("refreshes the online account once when checkout returns before routing resolves", async () => {
    state.accountId = undefined;
    const { rerender } = await mount(<Listener />);
    const listener = state.onOpen.mock.calls[0]?.[0];
    if (!listener) throw new Error("Missing return listener");
    listener({ event: "checkout_completed" });
    listener({ event: "checkout_completed" });
    expect(state.queryClient.invalidateQueries).not.toHaveBeenCalled();
    state.accountId = "acc";
    await rerender(<Listener />);
    expect(state.unsubscribe).toHaveBeenCalledOnce();
    expect(state.queryClient.invalidateQueries).toHaveBeenCalledExactlyOnceWith(
      {
        queryKey: ["acc", "subscription"],
      },
    );
    state.accountId = "other";
    await rerender(<Listener />);
    expect(state.queryClient.invalidateQueries).toHaveBeenCalledOnce();
    expect(state.success).not.toHaveBeenCalled();
  });

  it("only refreshes the active account on a return link, then announces a confirmed start once", async () => {
    state.subscription = null;
    const { rerender } = await mount(<Listener />);
    const listener = state.onOpen.mock.calls[0]?.[0];
    if (!listener) throw new Error("Missing return listener");
    listener({ event: "unrelated" });
    expect(state.queryClient.invalidateQueries).not.toHaveBeenCalled();
    listener({ event: "checkout_completed" });
    expect(state.queryClient.invalidateQueries).toHaveBeenCalledExactlyOnceWith(
      {
        queryKey: ["acc", "subscription"],
      },
    );
    state.subscription = undefined;
    await rerender(<Listener />);
    state.subscription = { ...active, status: "PAST_DUE" };
    await rerender(<Listener />);
    expect(state.setIsOpen).not.toHaveBeenCalled();
    expect(state.success).not.toHaveBeenCalled();

    state.subscription = active;
    await rerender(<Listener />);
    listener({ event: "checkout_completed" });
    await rerender(<Listener />);
    expect(state.setIsOpen).toHaveBeenCalledExactlyOnceWith(false);
    expect(state.success).toHaveBeenCalledExactlyOnceWith(
      "START.title",
      expect.anything(),
    );
  });

  it("ignores missing data and keeps subscription history separate for each account", async () => {
    const { rerender } = await mount(<Listener />);
    async function observe(subscription: Subscription | null | undefined) {
      state.subscription = subscription;
      await rerender(<Listener />);
    }
    await observe(active);
    await observe(undefined);
    await observe(active);
    state.accountId = "other";
    await observe(null);
    state.accountId = "acc";
    await observe(active);
    expect(state.success).not.toHaveBeenCalled();
    await observe({ ...active, priceId: "yearly" });
    expect(state.success).toHaveBeenCalledExactlyOnceWith(
      "CHANGE.title",
      expect.anything(),
    );
  });

  it("does not monitor checkout links for local users", async () => {
    state.accountId = LOCAL_ACCOUNT_ID;
    await mount(<Listener />);
    expect(state.onOpen).not.toHaveBeenCalled();
  });
});

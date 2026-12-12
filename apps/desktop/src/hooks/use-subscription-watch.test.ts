import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useDeeplinkListener } from "@desktop/hooks/use-deeplink-listener";
import { useSubscriptionWatch } from "@desktop/hooks/use-subscription-watch";

type Subscription = { priceId: string; status: string };
const state = vi.hoisted(() => ({
  accountId: "acc",
  subscription: undefined as Subscription | null | undefined,
  previous: { current: {} },
  onOpen: vi.fn<(_callback: (event: { event: string }) => void) => void>(),
  queryClient: { invalidateQueries: vi.fn() },
  setIsOpen: vi.fn(),
  success: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useCallback: (callback: unknown) => callback,
  useEffect: (run: () => void) => run(),
  useMemo: (run: () => unknown) => run(),
  useRef: () => state.previous,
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

function observe(subscription: Subscription | null | undefined) {
  state.subscription = subscription;
  useSubscriptionWatch();
}

describe("CloudBlink subscription confirmation", () => {
  const active = { priceId: "monthly", status: "ACTIVE" };

  beforeEach(() => {
    vi.clearAllMocks();
    state.accountId = "acc";
    state.previous.current = {};
    vi.stubGlobal("window", {
      electron: { deeplink: { onOpen: state.onOpen } },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("only refreshes the active account on a return link, then announces a confirmed start once", () => {
    observe(null);
    useDeeplinkListener();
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
    observe(undefined);
    observe({ ...active, status: "PAST_DUE" });
    expect(state.setIsOpen).not.toHaveBeenCalled();
    expect(state.success).not.toHaveBeenCalled();

    observe(active);
    listener({ event: "checkout_completed" });
    observe(active);
    expect(state.setIsOpen).toHaveBeenCalledExactlyOnceWith(false);
    expect(state.success).toHaveBeenCalledExactlyOnceWith(
      "START.title",
      expect.anything(),
    );
  });

  it("ignores missing data and keeps subscription history separate for each account", () => {
    observe(undefined);
    observe(active);
    observe(undefined);
    observe(active);
    state.accountId = "other";
    observe(null);
    state.accountId = "acc";
    observe(active);
    expect(state.success).not.toHaveBeenCalled();
    observe({ ...active, priceId: "yearly" });
    expect(state.success).toHaveBeenCalledExactlyOnceWith(
      "CHANGE.title",
      expect.anything(),
    );
  });

  it("does not monitor checkout links for local users", () => {
    state.accountId = LOCAL_ACCOUNT_ID;
    useDeeplinkListener();
    expect(state.onOpen).not.toHaveBeenCalled();
  });
});

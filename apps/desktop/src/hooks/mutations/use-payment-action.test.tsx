import { useChangePlan } from "@desktop/hooks/mutations/use-change-plan";
import { useCheckout } from "@desktop/hooks/mutations/use-checkout";
import { useBilling } from "@desktop/hooks/queries/use-billing";
import { useSubscription } from "@desktop/hooks/queries/use-subscription";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  accountId: "personal",
  createClient: vi.fn(),
  request: vi.fn(),
  change: vi.fn(),
  subscription: vi.fn(),
  billing: vi.fn(),
  browser: vi.fn(),
  complete: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/utils/error-toast", () => ({
  showErrorToast: mocks.error,
}));
vi.mock("sonner", () => ({ toast: { success: mocks.success } }));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({
    accountId: mocks.accountId,
    isOnlineAccount: mocks.accountId !== "local",
  }),
}));
vi.mock("@desktop/lib/trpc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@desktop/lib/trpc")>()),
  createTrpcClient: mocks.createClient,
}));

let client: QueryClient;
const initiallyOnline = onlineManager.isOnline();
const checkout = { id: "checkout", url: "https://checkout.example.invalid" };

function renderHook<T>(useHook: () => T) {
  let result!: T;
  function Card() {
    result = useHook();
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Card />
    </QueryClientProvider>,
  );
  return result;
}

function renderCard() {
  return renderHook(() => useCheckout({ onSuccess: mocks.complete }));
}

function delayRequest() {
  let finish!: () => void;
  mocks.request.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () => resolve(checkout);
    }),
  );
  return finish;
}

function switchAccount(accountId: string) {
  mocks.accountId = accountId;
  window.location.hash = `#/${accountId}/cloudblink`;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("WEB_URL", "https://web.example.invalid");
  vi.stubGlobal("window", {
    location: {},
    electron: { shell: { open: { browser: mocks.browser } } },
  });
  switchAccount("personal");
  mocks.createClient.mockReturnValue({
    payment: {
      checkout: { mutate: mocks.request },
      changePlan: { mutate: mocks.change },
      getSubscription: { query: mocks.subscription },
      billing: { query: mocks.billing },
    },
  });
  mocks.request.mockResolvedValue(checkout);
  client = new QueryClient();
});

afterEach(() => {
  client.clear();
  onlineManager.setOnline(initiallyOnline);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("CloudBlink plan changes", () => {
  it("only updates the original account when switching during a paid change", async () => {
    let finish!: () => void;
    mocks.change.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const personal = ["personal", "subscription"];
    const work = ["work", "subscription"];
    client.setQueryData(personal, { priceId: "yearly" });
    client.setQueryData(work, { priceId: "annual" });
    const change = renderHook(() =>
      useChangePlan({ onSuccess: mocks.complete }),
    );
    const result = change.mutateAsync({ priceId: "monthly" });
    expect(renderCard().isPending).toBe(true);
    await renderHook(useChangePlan).mutateAsync({ priceId: "larger" });
    await vi.waitFor(() => expect(mocks.change).toHaveBeenCalledOnce());
    expect(mocks.change).toHaveBeenCalledWith({ priceId: "monthly" });
    expect(mocks.createClient).toHaveBeenCalledExactlyOnceWith("personal");
    switchAccount("work");
    expect(renderCard().isPending).toBe(false);
    finish();
    await result;
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(client.getQueryState(personal)?.isInvalidated).toBe(true);
    expect(client.getQueryState(work)?.isInvalidated).toBe(false);
    await change.mutateAsync({ priceId: "yearly" });
    expect(mocks.change).toHaveBeenCalledOnce();
  });

  it("fails offline instead of queuing an invoice for the next session", async () => {
    onlineManager.setOnline(false);
    const error = new Error("offline");
    mocks.change.mockRejectedValueOnce(error);
    const result = renderHook(useChangePlan).mutateAsync({
      priceId: "monthly",
    });
    await expect(result).rejects.toBe(error);
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith(error);
    expect(client.isMutating()).toBe(0);
    switchAccount("work");
    onlineManager.setOnline(true);
    expect(mocks.change).toHaveBeenCalledOnce();
  });
});

describe("CloudBlink payment queries", () => {
  it("keeps delayed billing and subscription reads bound to their cache keys", async () => {
    const subscription = renderHook(useSubscription);
    const billing = renderHook(useBilling);
    mocks.subscription.mockResolvedValue({ priceId: "monthly" });
    mocks.billing.mockResolvedValue({ portalEnabled: true });
    switchAccount("work");
    await subscription.refetch();
    await billing.refetch();
    expect(mocks.createClient.mock.calls).toEqual([["personal"], ["personal"]]);
    expect(client.getQueryData(["personal", "subscription"])).toEqual({
      priceId: "monthly",
    });
    expect(client.getQueryData(["personal", "billing"])).toEqual({
      portalEnabled: true,
    });
    expect(client.getQueryData(["work", "subscription"])).toBeUndefined();
    expect(client.getQueryData(["work", "billing"])).toBeUndefined();
  });

  it("does not fetch payment data for the local account on a manual refresh", async () => {
    switchAccount("local");
    await renderHook(useSubscription).refetch();
    await renderHook(useBilling).refetch();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});

describe("CloudBlink checkout", () => {
  it("blocks repeated clicks and remounted pricing cards until checkout opens", async () => {
    const finish = delayRequest();
    const card = renderCard();
    card.mutate({ priceId: "yearly" });
    card.mutate({ priceId: "yearly" });
    const remounted = renderCard();
    expect(remounted.isPending).toBe(true);
    remounted.mutate({ priceId: "monthly" });
    expect(client.isMutating()).toBe(1);
    finish();
    await vi.waitFor(() => expect(client.isMutating()).toBe(0));
    expect(mocks.request).toHaveBeenCalledExactlyOnceWith({
      priceId: "yearly",
    });
    expect(mocks.browser).toHaveBeenCalledOnce();
    expect(mocks.complete).toHaveBeenCalledExactlyOnceWith({
      url: mocks.browser.mock.calls[0]?.[0],
    });
    expect(renderCard().isPending).toBe(false);
  });

  it("does not share pending state, links or notifications across accounts", async () => {
    const finish = delayRequest();
    const personal = renderCard();
    personal.mutate({ priceId: "yearly" });
    await vi.waitFor(() => expect(mocks.request).toHaveBeenCalledOnce());
    expect(mocks.createClient).toHaveBeenCalledExactlyOnceWith("personal");
    switchAccount("work");
    expect(renderCard().isPending).toBe(false);
    finish();
    await vi.waitFor(() => expect(client.isMutating()).toBe(0));
    expect(mocks.browser).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.complete).not.toHaveBeenCalled();
    personal.mutate({ priceId: "monthly" });
    expect(client.isMutating()).toBe(0);
    renderCard().mutate({ priceId: "monthly" });
    await vi.waitFor(() => expect(mocks.browser).toHaveBeenCalledOnce());
    expect(mocks.createClient).toHaveBeenLastCalledWith("work");
  });

  it("discards a click if the account changed before dispatch", async () => {
    renderCard().mutate({ priceId: "yearly" });
    switchAccount("work");
    await vi.waitFor(() => expect(client.isMutating()).toBe(0));
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("allows retry after a failed request", async () => {
    mocks.request.mockRejectedValueOnce(new Error("offline"));
    renderCard().mutate({ priceId: "yearly" });
    await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledOnce());
    expect(renderCard().isPending).toBe(false);
    renderCard().mutate({ priceId: "yearly" });
    await vi.waitFor(() => expect(mocks.browser).toHaveBeenCalledOnce());
  });

  it("cannot start payment from a local account", () => {
    switchAccount("local");
    renderCard().mutate({ priceId: "yearly" });
    expect(client.isMutating()).toBe(0);
    expect(mocks.request).not.toHaveBeenCalled();
  });
});

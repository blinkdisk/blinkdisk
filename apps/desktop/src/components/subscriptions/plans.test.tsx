import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { SubscriptionPlans } from "@desktop/components/subscriptions/plans";
import {
  formatPlanSize,
  formatPrice,
  getPlanChangeAction,
} from "@desktop/components/subscriptions/price";
import { Route } from "@desktop/routes/$accountId/cloudblink";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const state = vi.hoisted(() => ({
  online: true,
  hasAccounts: false,
  space: null as
    | {
        used: number;
        capacity: number;
        trialEndsAt?: string;
      }
    | null
    | undefined,
  spaceError: null as { code: string } | null,
  fetchingSpace: false,
  subscription: null as
    | {
        planId: string;
        priceId: string;
        status: "ACTIVE" | "TRIALING" | "PAST_DUE";
      }
    | null
    | undefined,
  fetchingSubscription: false,
  subscriptionError: null as Error | null,
  portalEnabled: true,
  checkoutPending: false,
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    t: (key: string, values = {}) => [key, ...Object.values(values)].join(" "),
  }),
}));

vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ isOnlineAccount: state.online }),
}));

vi.mock("@desktop/hooks/use-start-cloudblink", () => ({
  useStartCloudBlink: () => ({
    hasAccounts: state.hasAccounts,
    startCloudBlink: vi.fn(),
  }),
}));

vi.mock("@desktop/hooks/queries/use-vault-list", () => ({
  useVaultList: () => ({
    data: [{ id: "custom", provider: "EXTERNAL_DRIVE" }],
  }),
}));

vi.mock("@desktop/hooks/queries/use-backup-health", () => ({
  useBackupHealth: () => ({
    queries: [{ data: { latest: 1, totalSize: 40_000_000_000 } }],
  }),
}));

vi.mock("@desktop/hooks/queries/use-space", () => ({
  useSpace: () => ({
    data: state.online ? state.space : undefined,
    error: state.spaceError,
    isFetching: state.fetchingSpace,
  }),
}));

vi.mock("@desktop/hooks/queries/use-billing", () => ({
  useBilling: () => ({ data: { portalEnabled: state.portalEnabled } }),
}));

vi.mock("@desktop/hooks/queries/use-subscription", () => ({
  useSubscription: () => ({
    data: state.online ? state.subscription : undefined,
    isFetching: state.fetchingSubscription,
    error: state.subscriptionError,
  }),
}));

vi.mock("@desktop/hooks/mutations/use-open-billing-portal", () => ({
  useOpenBillingPortal: () => ({}),
}));

vi.mock("@desktop/hooks/mutations/use-checkout", () => ({
  useCheckout: () => ({ isPending: state.checkoutPending }),
}));

vi.mock("@desktop/components/dialogs/pending-checkout", () => ({
  PendingCheckoutDialog: () => null,
}));

vi.mock("@desktop/components/dialogs/plan-change", () => ({
  PlanChangeDialog: () => null,
}));

function renderCloudBlink() {
  const Page = Route.options.component;
  if (!Page) throw new Error("Missing CloudBlink page");
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>,
  );
}

describe("CloudBlink plans", () => {
  const [plan, larger] = SUBSCRIPTION_PLANS;
  const yearly = plan?.prices.find((price) => price.period === "YEARLY");
  const monthly = plan?.prices.find((price) => price.period === "MONTHLY");
  if (!plan || !monthly || !yearly)
    throw new Error("Missing monthly or yearly starter plan");

  beforeEach(() => {
    state.online = true;
    state.hasAccounts = false;
    state.space = null;
    state.spaceError = null;
    state.fetchingSpace = false;
    state.subscription = null;
    state.fetchingSubscription = false;
    state.subscriptionError = null;
    state.portalEnabled = true;
    state.checkoutPending = false;
  });

  it("offers sign-in instead of a network error or checkout for an unreadable saved session", () => {
    state.spaceError = { code: "ACCOUNT_SESSION_UNAVAILABLE" };
    state.space = { used: 0, capacity: 100_000_000_000 };
    const markup = renderCloudBlink();
    expect(markup).toContain("signIn");
    expect(markup).toContain("cloudblink:page.retry");
    expect(markup).not.toContain("loadError");
    expect(markup).not.toContain("plan.upgrade");
    expect(markup).not.toContain("newAccountTrial");
  });

  it.each([
    { hasAccounts: false, action: "signIn" },
    { hasAccounts: true, action: "chooseAccount" },
  ])("lets local users explore prices before $action", ({
    hasAccounts,
    action,
  }) => {
    state.online = false;
    state.hasAccounts = hasAccounts;
    const markup = renderCloudBlink();
    expect(markup).toContain('type="range"');
    expect(markup).toContain("newAccountTrial");
    expect(markup).toContain("fit.title");
    expect(markup).not.toContain("fit.estimate");
    expect(markup).not.toContain("empty.terms");
    expect(markup).toContain(formatPlanSize(plan));
    expect(markup).toContain(formatPrice(yearly.amount / 12, yearly.currency));
    expect(markup).toContain(formatPrice(yearly.amount, yearly.currency));
    expect(markup).toContain(action);
    expect(markup).not.toContain("plan.upgrade");
    expect(markup).not.toContain("plan.manage");
  });

  it("limits trial comparisons to local profiles and confirmed new accounts", () => {
    const vaults = [
      { id: "custom", name: "Custom", provider: "EXTERNAL_DRIVE" },
    ] as ZVaultType[];
    const compare = () =>
      renderToStaticMarkup(<SubscriptionPlans compareVaults={vaults} />);
    state.online = false;
    expect(compare()).toContain("trial 40 GB 100 GB");
    state.online = true;
    expect(compare()).toContain("trial 40 GB 100 GB");
    state.space = undefined;
    expect(compare()).not.toContain('id="backup-fit"');
    state.space = null;
    state.subscriptionError = new Error("offline");
    expect(compare()).not.toContain('id="backup-fit"');
    state.space = { capacity: 200_000_000_000, used: 0 };
    expect(compare()).not.toContain('id="backup-fit"');
    state.subscriptionError = null;
    expect(compare()).toContain("plan 40 GB 200 GB");
  });

  it("offers a free trial when the server returns no CloudBlink space", () => {
    const markup = renderCloudBlink();
    expect(markup).not.toContain("empty.terms");
    expect(markup).toContain(">trial ");
    expect(markup).not.toContain("inactive.title");
    expect(markup).not.toContain("plan.upgrade");
    expect(renderToStaticMarkup(<SubscriptionPlans />)).toContain(">button<");
  });

  it("uses trial setup when the storage endpoint returns SPACE_NOT_FOUND", () => {
    state.space = undefined;
    state.spaceError = { code: "SPACE_NOT_FOUND" };
    const markup = renderToStaticMarkup(<SubscriptionPlans />);
    expect(markup).toContain(">button<");
    expect(markup).not.toContain("plan.upgrade");
    expect(markup).not.toContain("plan.retry");
  });

  it.each([
    true,
    false,
  ])("withholds payment while storage is unknown (fetching %s)", (fetching) => {
    state.space = undefined;
    state.fetchingSpace = fetching;
    const markup = renderToStaticMarkup(<SubscriptionPlans />);
    expect(markup).toContain(fetching ? "plan.loading" : "plan.retry");
    expect(markup).not.toContain("plan.upgrade");
  });

  it("keeps checkout unavailable until the account’s subscription is known", () => {
    state.space = { used: 0, capacity: 100_000_000_000 };
    state.subscription = undefined;
    const markup = renderCloudBlink();
    expect(markup).toContain("plan.retry");
    expect(markup).not.toContain("plan.upgrade");
    expect(markup).not.toContain("plan.manage");
  });

  it.each([
    true,
    false,
  ])("withholds the trial while subscription status is unknown (fetching %s)", (fetching) => {
    state.subscription = undefined;
    state.fetchingSubscription = fetching;
    const markup = renderCloudBlink();
    expect(markup).toContain(fetching ? "plan.loading" : "plan.retry");
    expect(markup).not.toContain(">trial ");
    expect(markup).not.toContain(">button<");
    expect(markup).not.toContain("plan.upgrade");
  });

  it.each([
    { storage: "missing", space: null },
    { storage: "not found", space: undefined },
    { storage: "zero capacity", space: { used: 0, capacity: 0 } },
    { storage: "outdated", space: { used: 0, capacity: 100_000_000_000 } },
  ])("keeps billing accessible when paid storage is $storage", ({ space }) => {
    state.subscription = {
      planId: plan.id,
      priceId: yearly.id,
      status: "ACTIVE",
    };
    state.space = space;
    if (space === undefined) state.spaceError = { code: "SPACE_NOT_FOUND" };
    const markup = renderCloudBlink();
    expect(markup).toContain("storagePending.title");
    expect(markup).toContain("plan.storagePending");
    expect(markup).toContain("portal");
    expect(markup).toContain("plan.retry");
    expect(markup).not.toContain("inactive.title");
    expect(markup).not.toContain(">trial ");
    expect(markup).not.toContain(">button<");
    expect(markup).not.toContain("plan.upgrade");
  });

  it.each([
    "space",
    "subscription",
  ])("doesn’t trust cached data after a failed %s refetch", (query) => {
    state.space = { used: 0, capacity: 100_000_000_000 };
    if (query === "space") state.spaceError = { code: "INTERNAL_SERVER_ERROR" };
    else state.subscriptionError = new Error("offline");
    const markup = renderCloudBlink();
    expect(markup).toContain("loadError");
    expect(markup).toContain("plan.retry");
    expect(markup).not.toContain("plan.upgrade");
    expect(markup).not.toContain(">trial ");
  });

  it("doesn’t offer another trial on a failed refetch of a cached empty account", () => {
    state.spaceError = { code: "INTERNAL_SERVER_ERROR" };
    const markup = renderCloudBlink();
    expect(markup).toContain("loadError");
    expect(markup).toContain("plan.retry");
    expect(markup).not.toContain(">trial ");
    expect(markup).not.toContain(">button<");
  });

  it.each([
    true,
    false,
  ])("routes overdue accounts to billing or help, even with another plan selected (portal %s)", (portalEnabled) => {
    if (!larger?.prices[0]) throw new Error("Missing larger plan");
    state.portalEnabled = portalEnabled;
    state.subscription = {
      planId: larger.id,
      priceId: larger.prices[0].id,
      status: "PAST_DUE",
    };
    const capacity = larger.storageGB * 1_000_000_000;
    state.space = { used: capacity, capacity };
    const markup = renderCloudBlink();
    expect(markup).toContain(
      `used ${(1).toLocaleString(undefined, { style: "percent" })}`,
    );
    expect(markup).not.toContain("full.description");
    expect(markup).toContain("pastDue.title");
    expect(markup).toContain("status.PAST_DUE");
    expect(markup).toContain("plan.pastDue");
    expect(markup).toContain(
      portalEnabled ? "plan.manage" : "cloudblink:page.contactUs",
    );
    expect(markup).not.toContain("plan.downgrade");
    expect(markup).not.toContain("plan.yearlySavings");
    expect(markup).not.toContain("plan.switch");
  });

  it("prioritizes an overdue payment over trial setup when storage is missing", () => {
    state.subscription = {
      planId: plan.id,
      priceId: yearly.id,
      status: "PAST_DUE",
    };
    const markup = renderCloudBlink();
    expect(markup).toContain("pastDue.title");
    expect(markup).toContain("plan.manage");
    expect(markup).not.toContain(">trial ");
    expect(markup).not.toContain(">button<");
  });

  it("distinguishes accounts with expired storage from new accounts", () => {
    state.space = { used: 0, capacity: 0 };
    const markup = renderCloudBlink();
    expect(markup).toContain("inactive.title");
    expect(markup).not.toContain(">trial ");
    expect(markup).toContain("plan.upgrade");
  });

  it("shows expired trials as inactive even before storage cleanup", () => {
    state.space = {
      used: 32_000_000_000,
      capacity: 100_000_000_000,
      trialEndsAt: "2000-01-01",
    };
    const markup = renderCloudBlink();
    expect(markup).toContain("inactive.title");
    expect(markup).toContain("plan.upgrade");
    expect(markup).not.toContain("trial.description");
    expect(markup).not.toContain("68 GB");
  });

  it("shows the exact trial end date and remaining capacity", () => {
    const trialEndsAt = "2030-01-03T08:00:00.000Z";
    state.space = {
      used: 32_000_000_000,
      capacity: 100_000_000_000,
      trialEndsAt,
    };
    const markup = renderCloudBlink();
    expect(markup).toContain(trialEndsAt);
    expect(markup).toContain("trial.description");
    expect(markup).toContain("68 GB");
    expect(markup).not.toContain(">trial ");
  });

  it("warns when storage is full and still offers the billing portal", () => {
    state.subscription = {
      planId: plan.id,
      priceId: yearly.id,
      status: "ACTIVE",
    };
    const capacity = plan.storageGB * 1_000_000_000;
    state.space = { used: capacity, capacity };
    const markup = renderCloudBlink();
    expect(markup).toContain("full.title");
    expect(markup).toContain("portal");
  });

  it("shows a real yearly discount alongside the upgrade action", () => {
    state.space = { used: 0, capacity: 100_000_000_000 };
    const markup = renderToStaticMarkup(<SubscriptionPlans />);
    const saved = monthly.amount * 12 - yearly.amount;
    expect(markup).toContain(
      `plan.yearlySavings ${formatPrice(saved, yearly.currency)}`,
    );
    expect(markup).toContain("plan.upgrade");
  });

  it("disables the upgrade button while this account is opening checkout", () => {
    state.space = { used: 0, capacity: 100_000_000_000 };
    state.checkoutPending = true;
    const markup = renderToStaticMarkup(<SubscriptionPlans />);
    expect(markup).toContain("plan.upgrade");
    expect(markup).toMatch(
      /<button(?=[^>]* disabled="")(?=[^>]* aria-busy="true")/,
    );
  });

  it.each([
    monthly,
    yearly,
  ])("defaults to a subscriber’s current $period billing interval", (price) => {
    state.space = { used: 0, capacity: plan.storageGB * 1_000_000_000 };
    state.subscription = {
      planId: plan.id,
      priceId: price.id,
      status: "ACTIVE",
    };
    const markup = renderToStaticMarkup(<SubscriptionPlans />);
    expect(markup).toContain(`plan.rate.${price.period.toLowerCase()}`);
    expect(markup).not.toContain("plan.amount");
    expect(markup).toContain("plan.manage");
    expect(markup).not.toContain("plan.switch");
  });

  it("distinguishes changed plan size, billing interval and both together", () => {
    const largerYearly = larger?.prices.find(
      (price) => price.period === "YEARLY",
    );
    if (!larger || !largerYearly) throw new Error("Missing larger plan");
    expect(getPlanChangeAction(monthly.id, plan, "YEARLY")).toBe(
      "PERIOD_CHANGE",
    );
    expect(getPlanChangeAction(monthly.id, larger, "MONTHLY")).toBe("UPGRADE");
    expect(getPlanChangeAction(largerYearly.id, plan, "YEARLY")).toBe(
      "DOWNGRADE",
    );
    expect(getPlanChangeAction(monthly.id, larger, "YEARLY")).toBe(
      "PLAN_AND_PERIOD_CHANGE",
    );
    expect(getPlanChangeAction(largerYearly.id, plan, "MONTHLY")).toBe(
      "PLAN_AND_PERIOD_CHANGE",
    );
  });

  it("prevents a downgrade when the selected capacity is too small", () => {
    if (!larger?.prices[0]) throw new Error("Missing larger plan");
    state.subscription = {
      planId: larger.id,
      priceId: larger.prices[0].id,
      status: "ACTIVE",
    };
    state.space = {
      used: plan.storageGB * 1_000_000_000 + 1,
      capacity: larger.storageGB * 1_000_000_000,
    };
    const markup = renderToStaticMarkup(<SubscriptionPlans />);
    expect(markup).toContain("plan.insufficientStorage");
    expect(markup).toMatch(
      /<button[^>]* disabled=""[^>]*><span[^>]*>plan\.downgrade/,
    );
  });

  it.each([
    "ACTIVE",
    "TRIALING",
  ] as const)("allows an exact fit for a subscriber with status %s", (status) => {
    if (!larger?.prices[0]) throw new Error("Missing larger plan");
    state.subscription = {
      planId: larger.id,
      priceId: larger.prices[0].id,
      status,
    };
    state.space = {
      used: plan.storageGB * 1_000_000_000,
      capacity: larger.storageGB * 1_000_000_000,
    };
    const markup = renderToStaticMarkup(<SubscriptionPlans />);
    expect(markup).toContain("plan.downgrade");
    expect(markup).not.toContain("plan.insufficientStorage");
    expect(markup).not.toMatch(
      /<button[^>]* disabled=""[^>]*><span[^>]*>plan\.downgrade/,
    );
  });
});

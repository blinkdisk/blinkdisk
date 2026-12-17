import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";
import { TRIAL_DAYS, TRIAL_STORAGE } from "@blinkdisk/constants/space";
import {
  CloudBlinkSetup,
  CloudBlinkStorageNote,
} from "@desktop/components/dialogs/create-vault/storage-note";
import { formatSize } from "@desktop/lib/number";
import { renderToStaticMarkup } from "react-dom/server";

type Space = { capacity: number; used: number; trialEndsAt?: string };

const state = vi.hoisted(() => ({
  online: true,
  space: undefined as Space | null | undefined,
  subscription: null as
    | { status: string; planId?: string; priceId?: string }
    | null
    | undefined,
  subscriptionError: null as Error | null,
}));

vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ isOnlineAccount: state.online }),
}));

vi.mock("@desktop/hooks/queries/use-space", () => ({
  useSpace: () => ({ data: state.space }),
}));

vi.mock("@desktop/hooks/queries/use-subscription", () => ({
  useSubscription: () => ({
    data: state.subscription,
    error: state.subscriptionError,
  }),
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    language: "en",
    t: (key: string, values = {}) => [key, ...Object.values(values)].join(" "),
  }),
}));

function renderNote(online: boolean, space?: Space | null) {
  state.online = online;
  state.space = space;
  return renderToStaticMarkup(<CloudBlinkStorageNote />);
}

describe("CloudBlink storage summary", () => {
  beforeEach(() => {
    state.online = true;
    state.space = null;
    state.subscription = null;
    state.subscriptionError = null;
  });

  function renderSetup(onViewPlan?: () => void, creating = false) {
    return renderToStaticMarkup(
      <CloudBlinkSetup
        creating={creating}
        onChangeStorage={vi.fn()}
        onViewPlan={onViewPlan}
      >
        {(trial) => <form>{trial ? "start-trial" : "use-storage"}</form>}
      </CloudBlinkSetup>,
    );
  }

  it("keeps a submitted form mounted if the account refresh fails mid-creation", () => {
    state.subscriptionError = new Error("offline");
    const markup = renderSetup(vi.fn(), true);
    expect(markup).toContain("<form");
    expect(markup).not.toContain("storage.change");
    expect(markup).not.toContain("viewPlan");
  });

  it.each([
    "ACTIVE",
    "TRIALING",
    "PAST_DUE",
  ])("offers recovery instead of creating a trial when a %s account has no storage", (status) => {
    const plan = SUBSCRIPTION_PLANS[0];
    state.subscription = {
      status,
      planId: plan?.id,
      priceId: plan?.prices[0]?.id,
    };
    expect(renderNote(true, null)).toBe("missingStorage");
    const markup = renderSetup(vi.fn());
    expect(markup).toContain(
      status === "PAST_DUE" ? "pastDue.title" : "storagePending.title",
    );
    expect(markup).toContain("viewPlan");
    expect(markup).toContain("retry");
    expect(markup).toContain("storage.change");
    expect(markup).not.toContain("<form");
    expect(renderSetup()).toContain("contactUs");
    state.space = { capacity: 1000, used: 400 };
    expect(renderSetup()).toContain("use-storage");
  });

  it("only starts a new trial after verifying the account has no subscription", () => {
    state.subscription = undefined;
    expect(renderNote(true, null)).toBe("managed");
    expect(renderSetup()).not.toContain("<form");
    state.subscription = null;
    state.subscriptionError = new Error("offline");
    expect(renderSetup()).toContain("loadError");
    expect(renderSetup()).not.toContain("<form");
    state.subscriptionError = null;
    expect(renderSetup()).toContain("start-trial");
  });

  it("offers expired-trial recovery even when the previous capacity is still reported", () => {
    state.space = {
      capacity: TRIAL_STORAGE,
      used: 0,
      trialEndsAt: "2000-01-01",
    };
    const markup = renderSetup(vi.fn());
    expect(markup).not.toContain("<form");
    expect(markup).toContain("trialExpired");
    expect(markup).toContain("viewPlan");
    expect(markup).toContain("storage.change");
    expect(renderSetup()).toContain("contactUs");
    expect(renderSetup(vi.fn(), true)).toContain("use-storage");
    state.space.trialEndsAt = "2099-01-01";
    expect(renderSetup()).toContain("use-storage");
  });

  it("blocks setup when existing storage has zero capacity", () => {
    state.space = { capacity: 0, used: 0 };
    const markup = renderSetup(vi.fn());
    expect(markup).not.toContain("<form");
    expect(markup).toContain("noSpace");
    expect(markup).toContain("viewPlan");
    state.subscription = { status: "PAST_DUE" };
    expect(renderSetup()).toContain("pastDue.title");
    expect(renderSetup()).not.toContain("<form");
  });

  it("does not trust stale space when a subscription is invalid or failed to refresh", () => {
    state.space = { capacity: 1000, used: 400 };
    state.subscription = { status: "CANCELED" };
    expect(renderSetup()).toContain("loadError");
    expect(renderSetup()).not.toContain("<form");
    state.subscription = null;
    state.subscriptionError = new Error("offline");
    expect(renderSetup()).toContain("loadError");
    expect(renderSetup()).not.toContain("<form");
    expect(renderNote(true, state.space)).toBe("managed");
    state.subscriptionError = null;
    expect(renderSetup()).toContain("use-storage");
  });

  it("only offers a trial to new accounts", () => {
    const trial = `${TRIAL_DAYS} ${formatSize(TRIAL_STORAGE)}`;
    expect(renderNote(false)).toBe(`newAccountTrial ${trial}`);
    expect(renderNote(true, null)).toBe(`trialStorage ${trial}`);
    expect(renderNote(true)).toBe("managed");
  });

  it("shows free space on the existing plan without offering another trial", () => {
    expect(renderNote(true, { capacity: 1000, used: 400 })).toBe(
      `available ${formatSize(600)}`,
    );
    expect(renderNote(true, { capacity: 1000, used: 1000 })).toBe("noSpace");
    expect(renderNote(true, { capacity: 0, used: 400 })).toBe("noSpace");
  });

  it("distinguishes an ongoing trial from a new offer and paid storage", () => {
    const trial = {
      capacity: TRIAL_STORAGE,
      used: 1_000_000_000,
      trialEndsAt: "2099-01-15T12:00:00Z",
    };
    const note = renderNote(true, trial);
    expect(note).toBe(`activeTrial ${TRIAL_DAYS} ${formatSize(TRIAL_STORAGE)}`);
    expect(renderNote(true, { ...trial, used: TRIAL_STORAGE })).toBe(
      "trialFull",
    );
    expect(renderNote(true, { ...trial, trialEndsAt: "2000-01-01" })).toBe(
      "trialExpired",
    );
  });
});

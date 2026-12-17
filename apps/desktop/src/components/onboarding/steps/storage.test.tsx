import { TRIAL_STORAGE } from "@blinkdisk/constants/space";
import { OnboardingStorage } from "@desktop/components/onboarding/steps/storage";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  online: false,
  subscribed: false,
  space: undefined as { used: number; capacity: number } | null | undefined,
  bytes: 0,
  isCalculating: false,
  hasUnavailable: false,
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: (namespace: string) => ({
    t: (key: string, values?: { storage?: string }) =>
      `${namespace}.${key} ${values?.storage ?? ""}`,
  }),
}));

vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ isOnlineAccount: state.online }),
}));

vi.mock("@desktop/hooks/queries/use-space", () => ({
  useSpace: () => ({ data: state.space }),
}));

vi.mock("@desktop/hooks/queries/use-subscription", () => ({
  useSubscription: () => ({
    data: state.subscribed ? { status: "ACTIVE" } : null,
  }),
}));

vi.mock("@desktop/components/onboarding/progress", () => ({
  useOnboardingProgress: () => ({
    folderSelection: {
      summary: {
        bytes: state.bytes,
        isCalculating: state.isCalculating,
        hasUnavailable: state.hasUnavailable,
      },
    },
  }),
}));

vi.mock("@desktop/hooks/state/use-auth-dialog", () => ({
  useAuthDialog: () => ({ openAuthDialog: vi.fn() }),
}));

describe("onboarding storage choices", () => {
  beforeEach(() => {
    state.online = false;
    state.subscribed = false;
    state.space = undefined;
    state.bytes = TRIAL_STORAGE / 2;
    state.isCalculating = false;
    state.hasUnavailable = false;
  });

  it.each([
    { online: false, space: undefined },
    { online: true, space: null },
  ])("offers the trial without labeling custom storage as free when online=$online with space=$space", ({
    online,
    space,
  }) => {
    state.online = online;
    state.space = space;
    const markup = renderToStaticMarkup(<OnboardingStorage />);
    expect(markup).toContain("storage.cloudblink.trial");
    expect(markup).toContain("storage.cloudblink.price");
    expect(markup).toContain("storage.cloudblink.fits");
    expect(markup).toContain("storage.continue.trial");
    expect(markup).toContain("storage.custom.title");
    expect(markup).not.toContain("storage.custom.free");
    expect(markup).toContain('tabindex="-1"');
    expect(markup).toContain("aria-describedby");
  });

  it.each([
    "isCalculating",
    "hasUnavailable",
  ] as const)("doesn't recommend a plan based on partial measurements when %s", (status) => {
    state[status] = true;
    const markup = renderToStaticMarkup(<OnboardingStorage />);
    expect(markup).toContain(
      status === "isCalculating"
        ? "storage.cloudblink.calculating"
        : "storage.cloudblink.unavailable",
    );
    expect(markup).not.toContain("storage.cloudblink.fits");
    expect(markup).not.toContain("storage.cloudblink.price");
    expect(markup).toContain("storage.custom.title");
  });

  it("quotes the smallest plan that can hold the selected folders", () => {
    state.bytes = 300_000_000_000;
    const markup = renderToStaticMarkup(<OnboardingStorage />);
    expect(markup).toContain("storage.cloudblink.price 500");
    expect(markup).toContain("storage.cloudblink.exceeds");
  });

  it("does not quote a smaller plan when no plan fits", () => {
    state.bytes = 12_000_000_000_000;
    const markup = renderToStaticMarkup(<OnboardingStorage />);
    expect(markup).not.toContain("storage.cloudblink.price");
    expect(markup).toContain("storage.custom.title");
  });

  it("uses remaining space for existing accounts without advertising a new trial", () => {
    state.online = true;
    state.space = { capacity: TRIAL_STORAGE, used: TRIAL_STORAGE * 0.75 };
    const markup = renderToStaticMarkup(<OnboardingStorage />);
    expect(markup).toContain("storage.cloudblink.exceeds");
    expect(markup).toContain("storage.continue.cloudblink");
    expect(markup).not.toContain("storage.cloudblink.trial");
    expect(markup).not.toContain("storage.cloudblink.price");
  });

  it("does not claim trial eligibility while looking up an existing account", () => {
    state.online = true;
    state.space = undefined;
    const markup = renderToStaticMarkup(<OnboardingStorage />);
    expect(markup).not.toContain("storage.cloudblink.trial");
    expect(markup).not.toContain("storage.cloudblink.fits");
  });

  it("does not offer another trial when a paid plan has no storage", () => {
    state.online = true;
    state.subscribed = true;
    state.space = null;
    const markup = renderToStaticMarkup(<OnboardingStorage />);
    expect(markup).toContain("missingStorage");
    expect(markup).toContain("storage.custom.title");
    expect(markup).not.toContain("storage.cloudblink.trial");
    expect(markup).not.toContain("storage.cloudblink.fits");
    expect(markup).not.toContain("storage.continue.trial");
  });
});

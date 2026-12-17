vi.mock("@blinkdisk/constants/app", () => ({
  APP_SCHEME: "blinkdisk",
  APP_SCHEME_PROTOCOL: "blinkdisk:",
}));

vi.mock("@electron/auth", () => ({
  tryAuthenticateToken: vi.fn(),
}));

vi.mock("@electron/window", () => ({
  focusWindow: vi.fn(),
  sendWindow: vi.fn(),
}));

vi.mock("electron", () => ({
  app: {
    setAsDefaultProtocolClient: vi.fn(() => true),
    on: vi.fn(),
  },
}));

import { tryAuthenticateToken } from "@electron/auth";
import { onDeeplinkOpen } from "@electron/deeplink";
import { sendWindow } from "@electron/window";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("onDeeplinkOpen", () => {
  it("ignores invalid/malformed URLs", async () => {
    await expect(onDeeplinkOpen("not-a-valid-url")).resolves.toBeUndefined();
    expect(sendWindow).not.toHaveBeenCalled();
    expect(tryAuthenticateToken).not.toHaveBeenCalled();
  });

  it("ignores URLs with wrong protocol", async () => {
    await onDeeplinkOpen("https://example.com");

    expect(sendWindow).not.toHaveBeenCalled();
    expect(tryAuthenticateToken).not.toHaveBeenCalled();
  });

  it("sends deeplink.onOpen event for valid protocol URL", async () => {
    await onDeeplinkOpen("blinkdisk://settings");

    expect(sendWindow).toHaveBeenCalledWith("deeplink.onOpen", {
      event: "settings",
    });
  });

  it("extracts and authenticates token from auth callback URL", async () => {
    await onDeeplinkOpen("blinkdisk://auth/callback#token=mytoken123");

    expect(sendWindow).toHaveBeenCalledWith("deeplink.onOpen", {
      event: "auth",
    });
    expect(tryAuthenticateToken).toHaveBeenCalledWith({ token: "mytoken123" });
  });

  it("does not authenticate when hash doesn't start with #token=", async () => {
    await onDeeplinkOpen("blinkdisk://auth/callback#other=value");

    expect(sendWindow).toHaveBeenCalledWith("deeplink.onOpen", {
      event: "auth",
    });
    expect(tryAuthenticateToken).not.toHaveBeenCalled();
  });

  it("does not authenticate for non-auth hostnames", async () => {
    await onDeeplinkOpen("blinkdisk://settings/callback#token=abc");

    expect(sendWindow).toHaveBeenCalledWith("deeplink.onOpen", {
      event: "settings",
    });
    expect(tryAuthenticateToken).not.toHaveBeenCalled();
  });

  it("does not authenticate for non-callback paths", async () => {
    await onDeeplinkOpen("blinkdisk://auth/other#token=abc");

    expect(sendWindow).toHaveBeenCalledWith("deeplink.onOpen", {
      event: "auth",
    });
    expect(tryAuthenticateToken).not.toHaveBeenCalled();
  });
});

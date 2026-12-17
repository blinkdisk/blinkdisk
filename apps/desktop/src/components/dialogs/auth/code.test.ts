import {
  isAuthorizationCode,
  pasteAuthorizationCode,
} from "@desktop/components/dialogs/auth/code";

describe("isAuthorizationCode", () => {
  it("accepts the encoded identifier and state from the browser sign-in", () => {
    const code = Buffer.from(
      JSON.stringify({ identifier: "one-time-code", state: "pkce-state" }),
    ).toString("base64url");

    expect(isAuthorizationCode(code)).toBe(true);
  });

  it("rejects ordinary clipboard text and incomplete codes", () => {
    expect(isAuthorizationCode("ordinary clipboard text")).toBe(false);
    expect(isAuthorizationCode("not-a-code")).toBe(false);
    expect(
      isAuthorizationCode(
        Buffer.from(JSON.stringify({ identifier: "one-time-code" })).toString(
          "base64url",
        ),
      ),
    ).toBe(false);
    expect(
      isAuthorizationCode(
        Buffer.from(JSON.stringify({ state: "pkce-state" })).toString(
          "base64url",
        ),
      ),
    ).toBe(false);
  });
});

describe("pasting a desktop sign-in code", () => {
  const code = Buffer.from(
    JSON.stringify({ identifier: "code", state: "state" }),
  ).toString("base64url");
  const read = vi.fn();
  const token = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("window", {
      electron: { clipboard: { read }, auth: { token } },
    });
  });

  afterEach(() => {
    vi.resetAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    ["   ", "clipboardEmpty"],
    ["an ordinary note", "invalidClipboard"],
  ])("reports %s locally without sending clipboard data", async (text, reason) => {
    read.mockResolvedValue(text);
    expect(await pasteAuthorizationCode(() => true)).toEqual({
      ok: false,
      reason,
    });
    expect(token).not.toHaveBeenCalled();
  });

  it("does not submit a code when the dialog closed during clipboard access", async () => {
    read.mockResolvedValue(code);
    let open = true;
    const request = pasteAuthorizationCode(() => open);
    open = false;
    expect(await request).toBeNull();
    expect(token).not.toHaveBeenCalled();
  });

  it("forwards the padded code copied by the Electron web proxy", async () => {
    const clipboardCode = btoa(
      JSON.stringify({ identifier: "a".repeat(32), state: "b".repeat(16) }),
    );
    expect(clipboardCode.endsWith("==")).toBe(true);
    read.mockResolvedValue(` ${clipboardCode}\n`);
    token.mockResolvedValue({ ok: true });

    expect(await pasteAuthorizationCode(() => true)).toEqual({ ok: true });
    expect(token).toHaveBeenCalledWith({ token: clipboardCode });
    expect(isAuthorizationCode(`${clipboardCode}=`)).toBe(false);
    expect(isAuthorizationCode(`${clipboardCode}text`)).toBe(false);
  });

  it("ignores a late result after closing the dialog", async () => {
    let open = true;
    read.mockResolvedValue(` ${code}\n`);
    token.mockImplementation(async () => {
      open = false;
      return { ok: false, reason: "invalidCode" };
    });
    expect(await pasteAuthorizationCode(() => open)).toBeNull();
    expect(token).toHaveBeenCalledWith({ token: code });
  });

  it.each([
    "clipboard",
    "authentication",
  ])("does not forward private %s errors", async (step) => {
    read.mockResolvedValue(code);
    const request = step === "clipboard" ? read : token;
    request.mockRejectedValue(new Error(`/private/document - ${code}`));
    await expect(pasteAuthorizationCode(() => true)).resolves.toEqual({
      ok: false,
      reason: "unexpectedError",
    });
  });

  it("ignores clipboard failures after cancellation", async () => {
    read.mockRejectedValue(new Error("Failed to read clipboard"));
    let active = true;
    const attempt = pasteAuthorizationCode(() => active);
    active = false;
    await expect(attempt).resolves.toBeNull();
    expect(token).not.toHaveBeenCalled();
  });
});

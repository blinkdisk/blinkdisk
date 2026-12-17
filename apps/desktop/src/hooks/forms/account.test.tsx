import { useUpdateAccountForm } from "@desktop/hooks/forms/use-update-account-form";
import { useUpdatePreferencesForm } from "@desktop/hooks/forms/use-update-preferences-form";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  account: {
    id: "acc",
    email: "ana@example.com",
    name: "Ana María de la Cruz",
  },
  onlineAccount: true,
  i18n: { language: "en", changeLanguage: vi.fn() },
  update: vi.fn(),
  setTheme: vi.fn(),
  showError: vi.fn(),
}));

vi.mock("@desktop/hooks/queries/use-account", () => ({
  useAccount: () => ({ data: mocks.account }),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({
    accountId: mocks.account.id,
    isOnlineAccount: mocks.onlineAccount,
  }),
}));
vi.mock("@desktop/hooks/use-theme", () => ({
  useTheme: () => ({ theme: "system", setTheme: mocks.setTheme }),
}));
vi.mock("@desktop/i18n", () => ({ i18n: mocks.i18n }));
vi.mock("@blinkdisk/utils/error-toast", () => ({
  showErrorToast: mocks.showError,
}));

function renderForms() {
  const client = new QueryClient();
  let profile!: ReturnType<typeof useUpdateAccountForm>["form"];
  let setTheme!: (theme: "light" | "dark") => void;
  let setLanguage!: () => void;
  function Capture() {
    profile = useUpdateAccountForm().form;
    const prefs = useUpdatePreferencesForm();
    return (
      <>
        <profile.AppField name="firstName">{() => null}</profile.AppField>
        <profile.AppField name="lastName">{() => null}</profile.AppField>
        <prefs.AppField name="theme">
          {(field) => {
            setTheme = field.setValue;
            return null;
          }}
        </prefs.AppField>
        <prefs.AppField name="language">
          {(field) => {
            setLanguage = () => field.setValue("en");
            return null;
          }}
        </prefs.AppField>
      </>
    );
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Capture />
    </QueryClientProvider>,
  );
  return { client, profile, setTheme, setLanguage };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.account.name = "Ana María de la Cruz";
  mocks.onlineAccount = true;
  mocks.i18n.language = "en";
  mocks.update.mockResolvedValue({ data: {}, error: null });
  mocks.setTheme.mockResolvedValue(undefined);
  vi.stubGlobal("window", {
    electron: { auth: { account: { update: mocks.update } } },
  });
});

afterEach(() => {
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
});

describe("account names", () => {
  it.each([
    ["Ana María de la Cruz", "Ana", "María de la Cruz"],
    ["  Jean-Luc  van der  Berg   ", "Jean-Luc", "van der  Berg"],
    ["Chloé\tO’Connor", "Chloé", "O’Connor"],
    ["Avery", "Avery", ""],
  ])("keeps every name component in %s", (name, firstName, lastName) => {
    mocks.account.name = name;
    const { profile } = renderForms();
    expect(profile.state.values).toMatchObject({ firstName, lastName });
  });

  it("only trims the edges of an edited name and preserves the untouched field", async () => {
    const { profile } = renderForms();
    profile.setFieldValue("firstName", "   Anne Marie   ");
    expect(profile.state.isDefaultValue).toBe(false);
    await profile.handleSubmit();
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({
      firstName: "Anne Marie",
      lastName: "María de la Cruz",
      id: "acc",
      email: mocks.account.email,
    });
    expect(profile.state.values.firstName).toBe("Anne Marie");
    expect(profile.state.isDefaultValue).toBe(true);
  });

  it("round-trips an existing multiword name unchanged", async () => {
    const { profile } = renderForms();
    await profile.handleSubmit();
    const saved = mocks.update.mock.calls[0]?.[0];
    expect([saved.firstName, saved.lastName].join(" ")).toBe(
      mocks.account.name,
    );
  });

  it("keeps a later edit if an earlier save finishes after it", async () => {
    let finish!: () => void;
    mocks.update.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve({ data: {}, error: null });
      }),
    );
    const { profile } = renderForms();
    profile.setFieldValue("firstName", "Anne");
    const saving = profile.handleSubmit();
    await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledOnce());
    profile.setFieldValue("firstName", "Anne Marie");
    finish();
    await saving;
    expect(profile.state.values.firstName).toBe("Anne Marie");
  });

  it("keeps a failed edit so the user can retry", async () => {
    const failure = new Error("Offline");
    mocks.update.mockResolvedValueOnce({ data: null, error: failure });
    const { profile } = renderForms();
    profile.setFieldValue("lastName", "Ng");
    await profile.handleSubmit();
    expect(mocks.showError.mock.calls[0]?.[0]).toBe(failure);
    expect(profile.state.values.lastName).toBe("Ng");
    await profile.handleSubmit();
    expect(mocks.update).toHaveBeenCalledTimes(2);
  });

  it("keeps the name draft independent of preference mutations", () => {
    const { profile, setTheme } = renderForms();
    profile.setFieldValue("firstName", "Marie");
    setTheme("dark");
    expect(profile.state.values.firstName).toBe("Marie");
    expect(profile.state.isDefaultValue).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it.each([
    "",
    "  ",
    "x".repeat(51),
  ])("rejects an invalid name before saving", async (name) => {
    const { profile } = renderForms();
    profile.setFieldValue("lastName", name);
    await profile.handleSubmit();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe("device preferences", () => {
  it.each([
    true,
    false,
  ])("updates theme immediately while offline (signed in %s)", (onlineAccount) => {
    mocks.onlineAccount = onlineAccount;
    onlineManager.setOnline(false);
    const { client, setTheme } = renderForms();
    setTheme("dark");
    setTheme("light");
    expect(mocks.setTheme.mock.calls).toEqual([["dark"], ["light"]]);
    expect(mocks.i18n.changeLanguage).not.toHaveBeenCalled();
    expect(client.getMutationCache().getAll()).toHaveLength(0);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("skips an unchanged language", () => {
    renderForms().setLanguage();
    expect(mocks.i18n.changeLanguage).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it.each([
    true,
    false,
  ])("syncs a language change only for an online account (signed in %s)", async (onlineAccount) => {
    mocks.onlineAccount = onlineAccount;
    mocks.i18n.language = "en-GB";
    const { setLanguage, client } = renderForms();
    setLanguage();
    expect(mocks.i18n.changeLanguage).toHaveBeenCalledExactlyOnceWith("en");
    expect(mocks.setTheme).not.toHaveBeenCalled();
    await Promise.resolve();
    if (onlineAccount) {
      await vi.waitFor(() =>
        expect(mocks.update).toHaveBeenCalledExactlyOnceWith({
          id: "acc",
          language: "en",
        }),
      );
    } else {
      expect(client.getMutationCache().getAll()).toHaveLength(0);
    }
  });
});

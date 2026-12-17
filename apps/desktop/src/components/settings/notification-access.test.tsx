import { NotificationAccess } from "@desktop/components/settings/notification-access";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  buttons: new Map<string, () => void>(),
  dismiss: vi.fn(),
  requestPermission: vi.fn(),
  openSettings: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/ui/button", () => ({
  Button: ({
    children,
    onClick,
  }: {
    children: string | string[];
    onClick: () => void;
  }) => {
    const text = Array.isArray(children) ? children[0] : children;
    if (text) mocks.buttons.set(text, onClick);
    return text;
  },
}));
vi.mock("sonner", () => ({
  toast: { success: mocks.toast, info: mocks.toast, error: mocks.toast },
}));

const permission = ["app", "notificationPermission"];
const settings = ["app", "backupNotifications"];
let client: QueryClient;

function render(home = false) {
  mocks.buttons.clear();
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <NotificationAccess onDismiss={home ? mocks.dismiss : undefined} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient();
  client.setQueryData(["platform"], "macos");
  client.setQueryData(permission, "notDetermined");
  client.setQueryData(settings, {
    failed: true,
    partial: false,
    reminders: true,
  });
  vi.stubGlobal("window", {
    electron: { backupNotifications: mocks },
  });
});

afterEach(() => {
  client.clear();
  vi.unstubAllGlobals();
});

it("offers an explicit choice without asking the OS on render or dismissal", async () => {
  expect(render(true)).toContain("permission.title");
  expect(mocks.requestPermission).not.toHaveBeenCalled();
  mocks.buttons.get("permission.dismiss")?.();
  await vi.waitFor(() => expect(mocks.dismiss).toHaveBeenCalledOnce());
  expect(mocks.requestPermission).not.toHaveBeenCalled();
  expect(render()).toContain("permission.allow");
  expect(mocks.buttons.has("permission.dismiss")).toBe(false);
});

it.each([
  "authorized",
  "denied",
])("reflects %s without asking again", async (status) => {
  mocks.requestPermission.mockResolvedValue(status);
  render(true);
  mocks.buttons.get("permission.allow")?.();
  await vi.waitFor(() => expect(client.getQueryData(permission)).toBe(status));
  expect(render(true)).toBe("");
  expect(render()).not.toContain("permission.allow");
  if (status === "denied") {
    mocks.openSettings.mockResolvedValue(undefined);
    mocks.buttons.get("permission.settings")?.();
    expect(mocks.openSettings).toHaveBeenCalledOnce();
  }
  expect(mocks.requestPermission).toHaveBeenCalledOnce();
});

it("offers a retry only in Account when the status is unavailable", () => {
  client.setQueryData(permission, "unavailable");
  expect(render(true)).toBe("");
  expect(render()).toContain("permission.unavailable");
  expect(mocks.buttons.has("retry")).toBe(true);
});

it("respects disabled alerts, partial-only preferences and non-Mac devices", () => {
  client.setQueryData(settings, {
    failed: false,
    partial: false,
    reminders: true,
  });
  expect(render(true)).toBe("");
  client.setQueryData(settings, {
    failed: false,
    partial: true,
    reminders: true,
  });
  expect(render(true)).toContain("permission.partialTitle");
  client.setQueryData(["platform"], "linux");
  expect(render(true)).toBe("");
  expect(render()).toBe("");
});

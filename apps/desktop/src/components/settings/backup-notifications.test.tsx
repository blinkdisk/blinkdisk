import { BackupNotifications } from "@desktop/components/settings/backup-notifications";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

type Settings = Awaited<
  ReturnType<Window["electron"]["backupNotifications"]["get"]>
>;

const mocks = vi.hoisted(() => ({ set: vi.fn(), switches: vi.fn() }));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/ui/switch", () => ({
  Switch: (props: unknown) => {
    mocks.switches(props);
    return null;
  },
}));

const key = ["app", "backupNotifications"];
const defaults: Settings = { failed: true, partial: false, reminders: true };
const online = onlineManager.isOnline();
let client: QueryClient;

function render() {
  mocks.switches.mockClear();
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <BackupNotifications />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient();
  client.setQueryData(key, defaults);
  vi.stubGlobal("window", {
    electron: { backupNotifications: { set: mocks.set } },
  });
  mocks.set.mockImplementation((field, value) =>
    Promise.resolve({ ...client.getQueryData<Settings>(key), [field]: value }),
  );
});

afterEach(() => {
  onlineManager.setOnline(online);
  client.clear();
  vi.unstubAllGlobals();
});

it("saves opt-in partial alerts locally even when offline", async () => {
  onlineManager.setOnline(false);
  expect(render()).toContain("reminders.description");
  expect(mocks.switches.mock.calls.map(([props]) => props.checked)).toEqual([
    true,
    false,
    true,
  ]);
  mocks.switches.mock.calls[1]?.[0].onCheckedChange(true);
  await vi.waitFor(() => expect(client.isMutating()).toBe(0));
  expect(mocks.set).toHaveBeenCalledExactlyOnceWith("partial", true);
  expect(client.getQueryData(key)).toEqual({ ...defaults, partial: true });
});

it("distinguishes muted alerts from one-time notifications", () => {
  client.setQueryData(key, { ...defaults, failed: false, partial: true });
  expect(render()).toContain("reminders.muted");
  expect(mocks.switches.mock.calls[2]?.[0].disabled).toBe(true);
  expect(mocks.switches.mock.calls[2]?.[0].checked).toBe(false);
  client.setQueryData(key, { ...defaults, reminders: false });
  expect(render()).toContain("reminders.once");
  expect(mocks.switches.mock.calls[2]?.[0].disabled).toBe(false);
});

it("keeps the previous saved setting on a write failure", async () => {
  mocks.set.mockRejectedValueOnce(new Error("/private/file"));
  render();
  const toggle = mocks.switches.mock.calls[0]?.[0].onCheckedChange;
  expect(toggle).toBeTypeOf("function");
  toggle(false);
  await vi.waitFor(() => expect(client.isMutating()).toBe(0));
  expect(mocks.set).toHaveBeenCalledExactlyOnceWith("failed", false);
  expect(client.getQueryData(key)).toEqual(defaults);
});

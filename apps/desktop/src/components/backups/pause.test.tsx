import {
  BackupAllButton,
  BackupPauseNotice,
} from "@desktop/components/backups/pause";
import { BackupPauses } from "@desktop/components/settings/backup-pauses";
import { BackupPauseProvider } from "@desktop/hooks/use-backup-pause";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import type { PropsWithChildren, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type State = Awaited<ReturnType<Window["electron"]["backupPause"]["get"]>>;
type Action = PropsWithChildren<{ onClick?: () => void }>;
const mocks = vi.hoisted(() => ({
  buttons: vi.fn(),
  options: vi.fn(),
  switches: vi.fn(),
  set: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("sonner", () => ({ toast: { error: mocks.error } }));
vi.mock("@blinkdisk/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: PropsWithChildren) => children,
  DropdownMenuTrigger: ({ render }: { render: ReactNode }) => render,
  DropdownMenuContent: ({ children }: PropsWithChildren) => children,
  DropdownMenuSeparator: () => null,
  DropdownMenuItem: (props: Action) => {
    mocks.options(props);
    return props.children;
  },
}));
vi.mock("@blinkdisk/ui/button", () => ({
  Button: (props: Action) => {
    mocks.buttons(props);
    return props.children;
  },
}));
vi.mock("@blinkdisk/ui/switch", () => ({
  Switch: (props: unknown) => {
    mocks.switches(props);
    return null;
  },
}));

const initial: State = {
  pauseOnBattery: false,
  pauseOnMetered: false,
  onBattery: null,
  metered: null,
  until: null,
  error: false,
};
const key = ["app", "backupPause"];
let client: QueryClient;
const online = onlineManager.isOnline();

function render(element: ReactNode, data?: Partial<State>) {
  if (data) client.setQueryData(key, { ...initial, ...data });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <BackupPauseProvider>{element}</BackupPauseProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient();
  mocks.set.mockImplementation((patch) =>
    Promise.resolve({ ...client.getQueryData<State>(key), ...patch }),
  );
  vi.stubGlobal("window", { electron: { backupPause: { set: mocks.set } } });
});
afterEach(() => {
  onlineManager.setOnline(online);
  client.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const start = (
  <BackupAllButton busy={false} onClick={vi.fn()} icon={<span />} />
);

function renderEnabledStart() {
  mocks.buttons.mockClear();
  const menu = render(start);
  expect(menu).toContain("overview.sources.backupAll");
  expect(mocks.buttons).toHaveBeenCalledWith(
    expect.objectContaining({ onClick: start.props.onClick, disabled: false }),
  );
  return menu;
}

it.each([
  15, 60, 240,
])("can stop a running backup for %i minutes, including offline", async (minutes) => {
  onlineManager.setOnline(false);
  const now = Date.now();
  vi.spyOn(Date, "now").mockReturnValue(now);
  const html = render(
    <BackupAllButton busy onClick={vi.fn()} icon={<span />} />,
    {},
  );
  expect(html).toContain("explanation");
  expect(mocks.buttons.mock.calls[0]?.[0].disabled).toBe(true);
  expect(mocks.buttons.mock.calls[1]?.[0].disabled).toBe(false);
  const option = mocks.options.mock.calls.find(
    ([item]) => item.children === `duration.${minutes}`,
  );
  option?.[0].onClick();
  await vi.waitFor(() => expect(client.isMutating()).toBe(0));
  expect(mocks.set).toHaveBeenCalledWith({ until: now + minutes * 60_000 });
  expect(render(start)).toBe("");
  expect(render(<BackupPauseNotice network />)).toContain("until");
});

it("clears only the timer on resume, showing the automatic hold that remains", async () => {
  const notice = <BackupPauseNotice network />;
  const html = render(notice, {
    pauseOnBattery: true,
    onBattery: true,
    until: Date.now() + 60_000,
  });
  expect(html).toContain("overlap");
  expect(html).toContain("endTimer");
  mocks.buttons.mock.calls[0]?.[0].onClick();
  await vi.waitFor(() => expect(client.isMutating()).toBe(0));
  expect(mocks.set).toHaveBeenCalledWith({ until: null });
  expect(render(notice)).toContain("battery.active");
  expect(renderEnabledStart()).toContain("explanationOverlap");
});

it("offers an indefinite pause in both menus and resumes without rendering a time", async () => {
  expect(render(start, {})).toContain("duration.indefinite");
  mocks.options.mockClear();
  expect(render(<BackupPauses />)).toContain("duration.indefinite");
  const option = mocks.options.mock.calls.find(
    ([item]) => item.children === "duration.indefinite",
  );
  option?.[0].onClick();
  await vi.waitFor(() => expect(client.isMutating()).toBe(0));
  expect(mocks.set).toHaveBeenCalledWith({ until: "indefinite" });
  expect(render(start)).toBe("");
  expect(render(<BackupPauses />)).toContain("indefinite");
  const notice = render(<BackupPauseNotice network />);
  expect(notice).toContain("indefinite");
  expect(notice).toContain("resume");
  expect(notice).not.toContain("until");
  mocks.buttons.mock.lastCall?.[0].onClick();
  await vi.waitFor(() => expect(client.isMutating()).toBe(0));
  expect(mocks.set).toHaveBeenLastCalledWith({ until: null });
  expect(render(<BackupPauseNotice network />)).toBe("");
});

it("ends only the indefinite pause when a network hold is also active", async () => {
  const html = render(<BackupPauses />, {
    until: "indefinite",
    pauseOnMetered: true,
    metered: true,
  });
  expect(html).toContain("overlap");
  expect(html).toContain("endManual");
  expect(html).not.toContain("endTimer");
  mocks.buttons.mock.lastCall?.[0].onClick();
  await vi.waitFor(() => expect(client.isMutating()).toBe(0));
  expect(mocks.set).toHaveBeenCalledWith({ until: null });
  expect(render(<BackupPauseNotice network />)).toContain("metered.active");
});

it("distinguishes an unconfirmed manual pause from an active one", () => {
  const html = render(<BackupPauses />, { until: "indefinite", error: true });
  expect(html).toContain("requestedIndefinite");
  expect(html).toContain("applyError");
  expect(html).toContain("resume");
});

it("shows network holds only for affected destinations and keeps manual backup available", () => {
  const metered = { pauseOnMetered: true, metered: true };
  expect(render(<BackupPauseNotice network={false} />, metered)).toBe("");
  expect(render(<BackupPauseNotice network />)).toContain("metered.active");
  expect(
    render(<BackupPauseNotice network />, {
      ...metered,
      onBattery: true,
      pauseOnBattery: true,
    }),
  ).toContain("both");
  renderEnabledStart();
});

it.each([
  [Date.now() + 60_000, "endTimer"],
  ["indefinite", "endManual"],
] as const)("keeps a local resume action independent of a metered hold during %s", (until, overlap) => {
  const local = render(<BackupPauseNotice network={false} />, {
    until,
    pauseOnMetered: true,
    metered: true,
  });
  expect(local).toContain("resume");
  expect(local).not.toContain("overlap");
  expect(local).not.toContain(overlap);
  expect(render(<BackupPauseNotice network />)).toContain(overlap);
  expect(render(<BackupPauses />)).toContain(overlap);
});

it("saves only the changed preference and identifies unavailable OS information", async () => {
  const html = render(<BackupPauses />, { pauseOnBattery: true });
  expect(html).toContain("battery.unknown");
  expect(html).not.toContain("scheduledOnly");
  expect(html).toContain('aria-label="battery.helpLabel"');
  expect(html).toContain('aria-label="metered.helpLabel"');
  expect(html.match(/data-slot="tooltip-trigger"/g)).toHaveLength(2);
  expect(mocks.switches.mock.calls[0]?.[0].checked).toBe(true);
  const network = mocks.switches.mock.calls[1]?.[0];
  expect(network.checked).toBe(false);
  network.onCheckedChange(true);
  await vi.waitFor(() => expect(client.isMutating()).toBe(0));
  expect(mocks.set).toHaveBeenCalledWith({ pauseOnMetered: true });
  expect(render(<BackupPauses />)).toContain("metered.unknown");
  expect(render(<BackupPauseNotice network />)).toBe("");
});

it("does not claim a pause was applied to all vaults on a sync failure", () => {
  const html = render(<BackupPauseNotice network />, {
    error: true,
    until: Date.now() + 60_000,
  });
  expect(html).toContain("applyError");
  expect(html).toContain("retrying");
  expect(html).toContain("resume");
  expect(html).not.toContain("until");
});

it("keeps the previous state and reports a failed save without leaking the underlying error", async () => {
  mocks.set.mockRejectedValueOnce(new Error("/private/path"));
  render(start, {});
  mocks.options.mock.calls[0]?.[0].onClick();
  await vi.waitFor(() => expect(client.isMutating()).toBe(0));
  expect(mocks.error.mock.calls).toEqual([["saveError"]]);
  expect(render(<BackupPauseNotice network />)).toBe("");
});

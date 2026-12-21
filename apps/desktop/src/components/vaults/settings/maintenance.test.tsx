// @vitest-environment jsdom

import { MaintenanceNotice } from "@desktop/components/vaults/maintenance-notice";
import { VaultMaintenanceSettings } from "@desktop/components/vaults/settings/maintenance";
import type { MaintenanceStatus } from "@desktop/lib/maintenance";
import { mount } from "@desktop/test/mount";
import { act } from "react";

const hooks = vi.hoisted(() => ({
  mutate: vi.fn(),
  navigate: vi.fn(),
  search: vi.fn(),
  query: vi.fn(),
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => hooks.navigate,
  useSearch: hooks.search,
}));
vi.mock("@desktop/hooks/queries/core/use-vault-maintenance", () => ({
  useVaultMaintenance: hooks.query,
  useChangeMaintenance: () => ({ mutate: hooks.mutate, isPending: false }),
}));

const status: MaintenanceStatus = {
  revision: "revision-1",
  mode: "automatic",
  owner: "sam@studio",
  ownerId: "local",
  localId: "local",
  devices: [
    { id: "local", profile: "sam@studio", lastSeen: "2026-01-02T00:00:00Z" },
  ],
  thisComputer: true,
  eligible: true,
  coordinated: true,
  overdue: false,
  legacy: false,
  imported: false,
  running: false,
  busy: false,
  failed: false,
  attention: false,
  full: { enabled: true, seconds: 86400 },
  quick: { enabled: true, seconds: 3600 },
};

function setStatus(change: Partial<MaintenanceStatus> = {}) {
  hooks.query.mockReturnValue({ data: { ...status, ...change } });
}

function button(label: string) {
  const match = Array.from(document.querySelectorAll("button")).find(
    (el) => el.textContent === label || el.getAttribute("aria-label") === label,
  );
  if (!match) throw new Error(`Missing button ${label}`);
  return match;
}

async function chooseOption(trigger: string, label: string) {
  await act(async () => button(trigger).click());
  const option = Array.from(
    document.querySelectorAll<HTMLElement>('[role="option"]'),
  ).find((el) => el.textContent?.includes(label));
  if (!option) throw new Error(`Missing option ${label}`);
  await act(async () => option.click());
}

async function acknowledge() {
  expect(button("change").disabled).toBe(true);
  const check = document.querySelector<HTMLElement>('[role="checkbox"]');
  expect(check).toBeTruthy();
  await act(async () => check?.click());
  await act(async () => button("change").click());
}

beforeEach(() => {
  vi.clearAllMocks();
  hooks.search.mockReturnValue({ maintenance: true });
  setStatus();
});

describe("vault maintenance settings", () => {
  it("only requests detailed status once Advanced is expanded", async () => {
    hooks.search.mockReturnValue({});
    const { container } = await mount(<VaultMaintenanceSettings />);
    expect(button("advanced").getAttribute("aria-expanded")).toBe("false");
    expect(hooks.query).not.toHaveBeenCalled();
    await act(async () => button("advanced").click());
    expect(hooks.query).toHaveBeenCalledWith(true);
    expect(container.textContent).toContain("automaticHint");
    await act(async () => button("runLabel").click());
    expect(hooks.mutate).toHaveBeenCalledWith("run", expect.anything());
  });

  it("offers a guided handoff but no manual run for a different computer", async () => {
    setStatus({
      owner: "sam@retired",
      ownerId: "remote",
      thisComputer: false,
      overdue: true,
      attention: true,
    });
    const { container } = await mount(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain("runOn");
    expect(container.querySelector('[aria-label="runLabel"]')).toBeNull();
    expect(container.textContent).toContain("issues.overdue");
    await act(async () => button("takeOver").click());
    await acknowledge();
    expect(hooks.mutate).toHaveBeenCalledWith(
      {
        revision: status.revision,
        deviceId: "local",
        mode: "automatic",
        confirm: true,
      },
      expect.anything(),
    );
  });

  it("explains that a recovery without a backup creates a fixed assignment", async () => {
    setStatus({
      busy: true,
      thisComputer: false,
      eligible: false,
      recover: "token",
    });
    await mount(<VaultMaintenanceSettings />);
    await act(async () => button("recoverAction").click());
    expect(document.body.textContent).toContain("recoverText");
    expect(document.body.textContent).toContain("moveText");
    await acknowledge();
    expect(hooks.mutate.mock.calls[0]?.[0]).toEqual({
      revision: status.revision,
      deviceId: "local",
      mode: "manual",
      recover: "token",
      confirm: true,
    });
  });

  it("requires explicit local repair before editing conflicting settings", async () => {
    setStatus({
      conflict: true,
      issue: "conflict",
      thisComputer: false,
      attention: true,
    });
    const { container } = await mount(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain("issues.conflict");
    expect(button("computer").disabled).toBe(true);
    expect(button("full.interval").disabled).toBe(true);
    await act(async () => button("resolveAction").click());
    expect(document.body.textContent).toContain("stopAll");
    expect(document.body.textContent).toContain("resolveText");
    expect(document.body.textContent).toContain("moveText");
    await acknowledge();
    expect(hooks.mutate.mock.calls[0]?.[0]).toEqual({
      revision: status.revision,
      deviceId: "local",
      mode: "manual",
      resolve: true,
      confirm: true,
    });
  });

  it.each([
    "automatic",
    "external",
  ] as const)("checks a repaired %s vault without offering an ownership change", async (mode) => {
    setStatus({
      mode,
      owner: "sam@studio",
      ownerId: "remote",
      issue: "index",
      attention: true,
      thisComputer: false,
      eligible: false,
    });
    const { container } = await mount(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain(
      mode === "external" ? "issues.externalIndex" : "issues.index",
    );
    expect(container.textContent).not.toContain("takeOver");
    expect(button("computer").disabled).toBe(true);
    await act(async () => button("verify").click());
    expect(hooks.mutate).toHaveBeenCalledExactlyOnceWith(
      "verify",
      expect.anything(),
    );
  });

  it("keeps all actions disabled if the local maintenance profile cannot be loaded", async () => {
    setStatus({
      issue: "profile",
      attention: true,
      thisComputer: false,
      localId: "",
    });
    const { container } = await mount(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain("issues.profile");
    expect(container.textContent).toContain("profileHint");
    expect(container.textContent).not.toContain("previousInstallation");
    expect(container.textContent).not.toContain("takeOver");
    expect(button("computer").disabled).toBe(true);
    expect(button("quick.interval").disabled).toBe(true);
  });

  it("distinguishes a previous installation from this computer even with the same profile", async () => {
    setStatus({
      mode: "manual",
      thisComputer: false,
      ownerId: "retired",
      devices: [
        ...status.devices,
        {
          id: "retired",
          profile: status.owner,
          lastSeen: "2026-01-02T00:00:00Z",
        },
      ],
    });
    const { container } = await mount(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain("previousFixed");
    expect(container.textContent).toContain("previousInstallation");
    expect(container.textContent).not.toContain("runOn");
    await chooseOption("computer", "thisComputer");
    await acknowledge();
    expect(hooks.mutate.mock.calls[0]?.[0]).toMatchObject({
      deviceId: "local",
      mode: "manual",
      confirm: true,
    });
  });

  it("pins a registered computer and hides legacy names even after migration", async () => {
    setStatus({
      devices: [
        ...status.devices,
        { id: "old", profile: "prf_a@dev_b", lastSeen: "2026-01-02T00:00:00Z" },
      ],
    });
    await mount(<VaultMaintenanceSettings />);
    await chooseOption("computer", "previousComputer");
    expect(document.body.textContent).not.toContain("dev_b");
    expect(document.body.textContent).toContain("moveText");
    await act(async () => button("confirm").click());
    expect(hooks.mutate.mock.calls[0]?.[0]).toEqual({
      revision: status.revision,
      deviceId: "old",
      mode: "manual",
      confirm: true,
    });
  });

  it("requires confirmation when switching a Kopia vault to automatic", async () => {
    setStatus({
      mode: "external",
      thisComputer: false,
      eligible: false,
      imported: true,
    });
    await mount(<VaultMaintenanceSettings />);
    await chooseOption("computer", "automatic");
    expect(document.body.textContent).toContain("stopKopia");
    expect(button("confirm").disabled).toBe(true);
    await act(async () =>
      document.querySelector<HTMLElement>('[role="checkbox"]')?.click(),
    );
    await act(async () => button("confirm").click());
    expect(hooks.mutate.mock.calls[0]?.[0]).toEqual({
      revision: status.revision,
      mode: "automatic",
      confirm: true,
    });
  });

  it("validates and saves a custom interval without changing the other cycle", async () => {
    await mount(<VaultMaintenanceSettings />);
    await chooseOption("full.interval", "interval.custom");
    const input = document.querySelector<HTMLInputElement>(
      '[aria-label="interval.amount"]',
    );
    expect(input).toBeTruthy();
    async function enter(value: string) {
      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        )?.set?.call(input, value);
        input?.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
    await enter("366");
    expect(button("save").disabled).toBe(true);
    expect(document.body.textContent).toContain("interval.invalid");
    await enter("11");
    await act(async () => button("save").click());
    expect(hooks.mutate.mock.calls[0]?.[0]).toEqual({
      revision: status.revision,
      full: { enabled: true, seconds: 11 * 86400 },
    });
  });

  it("explains the required backup before automatic takeover", async () => {
    setStatus({
      owner: "sam@retired",
      thisComputer: false,
      eligible: false,
      overdue: true,
      attention: true,
    });
    const { container } = await mount(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain("firstBackup");
    await act(async () => button("takeOver").click());
    expect(document.body.textContent).toContain("moveText");
    expect(document.body.textContent).not.toContain("automaticMove");
  });

  it("does not display internal profile IDs from legacy vaults", async () => {
    setStatus({
      owner: "prf_first@dev_12345",
      ownerId: undefined,
      thisComputer: false,
      legacy: true,
      coordinated: false,
    });
    const { container } = await mount(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain("oldProfile");
    expect(container.textContent).not.toContain("dev_12345");
    expect(container.textContent).toContain("takeOver");
    await act(async () => button("takeOver").click());
    expect(document.body.textContent).toContain("legacyMove");
    expect(document.body.textContent).not.toContain("automaticMove");
  });

  it.each([
    "prf_first@dev_12345",
    "sam@studio",
  ])("recognizes the current legacy profile %s before and after a backup", async (profile) => {
    const data = {
      owner: profile,
      ownerId: undefined,
      legacy: true,
      coordinated: false,
      devices: [{ id: "local", profile, lastSeen: "2026-01-02T00:00:00Z" }],
    };
    setStatus({
      ...data,
      thisComputer: false,
      eligible: false,
      attention: true,
    });
    const { container, rerender } = await mount(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain("legacyLocal");
    expect(container.textContent).not.toContain("takeOver");
    expect(container.textContent).not.toContain("runOn");
    expect(container.textContent).not.toContain("dev_12345");
    setStatus({ ...data, thisComputer: true, eligible: true });
    await rerender(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain("localOwner");
    expect(container.textContent).not.toContain("oldProfile");
    expect(button("runLabel").disabled).toBe(false);
    await act(async () => button("computer").click());
    expect(document.body.textContent).not.toContain("previousComputer");
    expect(document.body.textContent).not.toContain("previousInstallation");
    expect(document.body.textContent).not.toContain("dev_12345");
  });

  it("keeps an imported repository under Kopia control", async () => {
    setStatus({
      mode: "external",
      thisComputer: false,
      imported: true,
      eligible: false,
      coordinated: false,
    });
    const { container } = await mount(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain("externalOwner");
    expect(container.querySelector('[role="switch"]')).toBeNull();
    expect(container.querySelector('[aria-label="runLabel"]')).toBeNull();
    expect(hooks.mutate).not.toHaveBeenCalled();
  });

  it("prevents a second run and schedule changes while running", async () => {
    setStatus({ running: true });
    const { container } = await mount(<VaultMaintenanceSettings />);
    expect(container.textContent).toContain("running");
    expect(container.querySelector('[aria-label="runLabel"]')).toBeNull();
    expect(button("computer").disabled).toBe(true);
    expect(button("full.interval").disabled).toBe(true);
  });

  it("asks before turning off one schedule and leaves the other untouched", async () => {
    await mount(<VaultMaintenanceSettings />);
    const toggle = document.querySelector<HTMLElement>(
      '[role="switch"][aria-label="quick.switch"]',
    );
    expect(toggle).toBeTruthy();
    await act(async () => toggle?.click());
    expect(document.body.textContent).toContain("quick.off");
    expect(hooks.mutate).not.toHaveBeenCalled();
    await act(async () => button("turnOff").click());
    expect(hooks.mutate).toHaveBeenCalledWith(
      { revision: status.revision, quick: { enabled: false, seconds: 3600 } },
      expect.anything(),
    );
  });

  it("blocks an open schedule confirmation when another computer starts maintenance", async () => {
    const { rerender } = await mount(<VaultMaintenanceSettings />);
    const toggle = document.querySelector<HTMLElement>(
      '[role="switch"][aria-label="full.switch"]',
    );
    expect(toggle).toBeTruthy();
    await act(async () => toggle?.click());
    expect(button("turnOff").disabled).toBe(false);
    setStatus({ busy: true });
    await rerender(<VaultMaintenanceSettings />);
    expect(button("turnOff").disabled).toBe(true);
    await act(async () => button("turnOff").click());
    expect(hooks.mutate).not.toHaveBeenCalled();
    expect(button("cancel").disabled).toBe(false);
  });

  it("shows a notice only when intervention is needed and links directly to the panel", async () => {
    const { container, rerender } = await mount(<MaintenanceNotice />);
    expect(container.textContent).toBe("");
    setStatus({ issue: "index", attention: true });
    await rerender(<MaintenanceNotice />);
    expect(container.textContent).toContain("issues.index");
    await act(async () => button("review").click());
    expect(hooks.navigate).toHaveBeenCalledWith({
      to: "/$accountId/$vaultId/settings",
      search: { maintenance: true },
    });
  });
});

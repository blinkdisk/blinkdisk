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
    expect(button("change").disabled).toBe(true);
    const checkbox = document.querySelector<HTMLElement>('[role="checkbox"]');
    expect(checkbox).toBeTruthy();
    await act(async () => checkbox?.click());
    await act(async () => button("change").click());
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

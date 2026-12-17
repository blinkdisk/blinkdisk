vi.mock("@blinkdisk/schemas/directory", () => ({}));
const accounts = vi.hoisted(() => ({
  selected: null as string | null,
  active: true,
  localVaults: ["vault-a", "vault-b"],
}));
const disk = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  warn: vi.fn(),
  storage: {
    isEncryptionAvailable: vi.fn(),
    getSelectedStorageBackend: vi.fn(),
    encryptString: vi.fn(),
    decryptString: vi.fn(),
  },
}));
vi.mock("@electron/path", () => ({ globalConfigDirectory: () => "/profile" }));
vi.mock("@electron/log", () => ({ log: { warn: disk.warn } }));
vi.mock("electron-store", () => ({
  default: class {
    get = disk.read;
    set = disk.write;
  },
}));
vi.mock("@electron/store", () => ({
  store: {
    get(key: string) {
      if (key === "currentAccountId") return accounts.selected;
      if (key === "accounts.alice.active") return accounts.active;
    },
  },
}));
vi.mock("@electron/db", () => {
  function account(ids: () => string[]) {
    return {
      vault: {
        find: ({ status }: { status: string }) => ({
          fetch: () => (status === "ACTIVE" ? ids().map((id) => ({ id })) : []),
        }),
      },
    };
  }
  return {
    collections: {
      local: account(() => accounts.localVaults),
      alice: account(() => ["vault-a", "vault-c"]),
    },
  };
});
vi.mock("node:fs/promises", () => ({
  chmod: vi.fn(),
  readdir: vi.fn(),
  symlink: vi.fn(),
}));
vi.mock("node:os", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:os")>()),
  platform: vi.fn(),
}));
vi.mock("@electron/fs", () => ({ fileExists: vi.fn() }));
vi.mock("@electron/vault/fetch", () => ({ fetchVault: vi.fn() }));
vi.mock("@electron/vault/manage", () => ({ getVault: vi.fn() }));
vi.mock("@electron/window", () => ({ window: {} }));
vi.mock("electron", () => ({
  app: { getPath: vi.fn() },
  dialog: { showOpenDialog: vi.fn() },
  safeStorage: disk.storage,
}));

import { chmod, readdir, symlink } from "node:fs/promises";
import { platform } from "node:os";
import { join } from "node:path";
import { fileExists } from "@electron/fs";
import { generateDuplicateName, splitFileName } from "@electron/restore";
import { fetchVault } from "@electron/vault/fetch";
import { getVault } from "@electron/vault/manage";
import type { VaultInstance } from "@electron/vault/types";
import { dialog } from "electron";

describe("restore history", () => {
  let dismissRestores: typeof import("@electron/restore").dismissRestores;
  let listRestores: typeof import("@electron/restore").listRestores;
  let restoreDirectory: typeof import("@electron/restore").restoreDirectory;
  let restoreMultiple: typeof import("@electron/restore").restoreMultiple;
  let restoreSingle: typeof import("@electron/restore").restoreSingle;
  const scope = { accountId: "local", vaultId: "vault-a" };
  const zip = {
    ...scope,
    objectId: "contents",
    options: { type: "ZIP", filePath: "/sample/notes.zip", compress: false },
  } as const;
  const selection = { ...scope, dialogTitle: "Choose folder" };
  const file = { type: "FILE", objectId: "entry", name: "notes.txt" } as const;
  const task = { id: "task", status: "RUNNING" };
  const summary = { summary: { files: 2 } };

  async function restart() {
    vi.resetModules();
    ({
      dismissRestores,
      listRestores,
      restoreDirectory,
      restoreMultiple,
      restoreSingle,
    } = await import("@electron/restore"));
  }
  beforeEach(async () => {
    await restart();
    const sealed = new Map<string, string>();
    disk.storage.isEncryptionAvailable.mockReturnValue(true);
    disk.storage.getSelectedStorageBackend.mockReturnValue("gnome_libsecret");
    disk.storage.encryptString.mockImplementation((value: string) => {
      const token = `sealed-${sealed.size}`;
      sealed.set(token, value);
      return Buffer.from(token);
    });
    disk.storage.decryptString.mockImplementation((token: Buffer) =>
      sealed.get(token.toString()),
    );
    disk.write.mockImplementation((_, entries) =>
      disk.read.mockReturnValue(structuredClone(entries)),
    );
    accounts.selected = null;
    accounts.active = true;
    accounts.localVaults = ["vault-a", "vault-b"];
    vi.useFakeTimers();
    vi.mocked(platform).mockReturnValue("linux");
    vi.mocked(getVault).mockReturnValue({ id: "vault-a" } as VaultInstance);
    vi.mocked(dialog.showOpenDialog).mockResolvedValue({
      canceled: false,
      filePaths: ["/sample"],
    });
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it("combines all active vaults and sources newest first, until dismissed", async () => {
    vi.mocked(fetchVault).mockResolvedValue({ ...task, status: "SUCCESS" });
    const startedAt = Date.now();
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(1);
    await restoreSingle({ ...selection, item: file, vaultId: "vault-b" });
    await vi.advanceTimersByTimeAsync(1);
    await restoreSingle({ ...selection, item: { ...file, name: "new.txt" } });
    await vi.advanceTimersByTimeAsync(86_400_000);
    const entries = await listRestores({ accountId: "local" });
    expect(entries).toMatchObject([
      {
        vaultId: "vault-a",
        label: "new.txt",
        startedAt: startedAt + 2,
        files: 1,
        directories: 0,
      },
      { vaultId: "vault-b", label: "notes.txt", startedAt: startedAt + 1 },
      {
        vaultId: "vault-a",
        startedAt,
        finishedAt: startedAt,
        status: "COMPLETE",
        progress: 1,
        files: 0,
        directories: 1,
      },
    ]);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(3);
    const ids = entries.map((entry) => entry.id);
    await dismissRestores({
      accountId: "local",
      ids: [...ids.slice(0, 2), "unknown"],
    });
    expect(await listRestores(scope)).toEqual(entries.slice(2));
    await dismissRestores({ accountId: "local", ids });
    expect(await listRestores(scope)).toEqual([]);
  });

  it("restores only encrypted private details after restart and remembers dismissals", async () => {
    vi.mocked(fetchVault).mockResolvedValue({ ...task, status: "SUCCESS" });
    await restoreDirectory({ ...zip, label: "Tax receipts" });
    await restoreSingle({ ...selection, item: file });
    await restoreMultiple({
      ...selection,
      items: [{ ...file, name: "single.txt" }],
    });
    await restoreMultiple({
      ...selection,
      items: [file, { ...file, name: "unused.txt" }],
    });
    await vi.advanceTimersByTimeAsync(0);
    const before = await listRestores(scope);
    expect(before.map((entry) => entry.label)).toEqual([
      undefined,
      "single.txt",
      "notes.txt",
      "Tax receipts",
    ]);
    expect(before.every((entry) => entry.destination === "/sample")).toBe(true);
    expect(JSON.stringify(before)).not.toContain("encryptedDetails");
    expect(JSON.stringify(disk.write.mock.calls)).not.toMatch(
      /sample|Tax receipts|\.txt|\.zip|sourceId|objectId|destination/,
    );
    expect(disk.storage.encryptString).toHaveBeenCalledTimes(4);
    await restart();
    expect(await listRestores(scope)).toEqual(before);
    expect(await listRestores(scope)).toEqual(before);
    expect(disk.storage.decryptString).toHaveBeenCalledTimes(4);
    await dismissRestores({
      accountId: "local",
      ids: before.map((item) => item.id),
    });
    await restart();
    expect(await listRestores(scope)).toEqual([]);
  });

  it.each([
    "basic_text",
    "unknown",
    "locked",
    "encryption-error",
  ])("keeps labels and paths in memory only when the keyring is %s", async (backend) => {
    if (backend === "locked")
      disk.storage.isEncryptionAvailable.mockReturnValue(false);
    else if (backend === "encryption-error")
      disk.storage.encryptString.mockImplementation(() => {
        throw new Error("/sample/notes.txt");
      });
    else disk.storage.getSelectedStorageBackend.mockReturnValue(backend);
    await restoreSingle({ ...selection, item: file });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { label: "notes.txt", destination: "/sample" },
    ]);
    if (backend !== "encryption-error")
      expect(disk.storage.encryptString).not.toHaveBeenCalled();
    expect(JSON.stringify(disk.write.mock.calls)).not.toMatch(
      /sample|\.txt|encryptedDetails/,
    );
    expect(JSON.stringify(disk.warn.mock.calls)).not.toMatch(/sample|\.txt/);
    await restart();
    const after = await listRestores(scope);
    expect(after).toMatchObject([
      { vaultId: "vault-a", files: 1, directories: 0, status: "COMPLETE" },
    ]);
    expect(after[0]).not.toHaveProperty("destination");
    expect(after[0]).not.toHaveProperty("label");
    expect(disk.storage.decryptString).not.toHaveBeenCalled();
  });

  it("never decrypts another account's data and tolerates changed keys and malformed entries", async () => {
    await restoreSingle({ ...selection, item: file });
    await vi.advanceTimersByTimeAsync(0);
    const record = disk.read()[0];
    disk.read.mockReturnValue([
      null,
      { ...record, id: "bogus", status: "RUNNING" },
      {
        ...record,
        label: "injected",
        destination: "/leak",
        sourceId: "private",
      },
    ]);
    await restart();
    accounts.selected = "alice";
    expect(await listRestores({ accountId: "alice" })).toEqual([]);
    expect(disk.storage.decryptString).not.toHaveBeenCalled();
    accounts.selected = "local";
    disk.storage.decryptString.mockImplementation(() => {
      throw new Error("/sample/notes.txt");
    });
    const summary = await listRestores(scope);
    expect(summary).toMatchObject([{ status: "COMPLETE", files: 1 }]);
    expect(JSON.stringify(summary)).not.toMatch(
      /label|destination|sourceId|encryptedDetails/,
    );
    expect(JSON.stringify(disk.warn.mock.calls)).not.toMatch(/sample|\.txt/);
  });

  it.each([
    "RUNNING",
    "CANCELING",
  ])("shows %s at quit as unknown on restart, never as success", async (status) => {
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce(summary)
      .mockResolvedValueOnce({ ...task, status });
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    const [running] = await listRestores(scope);
    expect(running?.status).toBe(status);
    vi.clearAllTimers();
    await restart();
    const restored = await listRestores(scope);
    expect(restored).toMatchObject([
      { id: running?.id, status: "UNKNOWN", progress: 0 },
    ]);
    expect(restored[0]).not.toHaveProperty("finishedAt");
    await dismissRestores({
      accountId: "local",
      ids: restored.map((entry) => entry.id),
    });
    await restart();
    expect(await listRestores(scope)).toEqual([]);
  });

  it("surfaces dismissal write errors without discarding history or leaking the path", async () => {
    await restoreSingle({ ...selection, item: file });
    await vi.advanceTimersByTimeAsync(0);
    const entries = await listRestores(scope);
    const dismissal = {
      accountId: "local",
      ids: entries.map((entry) => entry.id),
    };
    disk.write.mockImplementationOnce(() => {
      throw new Error("/private/path");
    });
    await expect(dismissRestores(dismissal)).rejects.toThrow(
      /^Could not dismiss restores$/,
    );
    expect(await listRestores(scope)).toEqual(entries);
    expect(JSON.stringify(disk.warn.mock.calls)).not.toContain("/private/path");
    await dismissRestores(dismissal);
    expect(await listRestores(scope)).toEqual([]);
  });

  it.each([
    1, 2,
  ])("preserves both old and new restores after %i failed history reads", async (failures) => {
    await restoreSingle({ ...selection, item: file });
    await vi.advanceTimersByTimeAsync(1);
    const [existing] = await listRestores(scope);
    await restart();
    disk.write.mockClear();
    for (let i = 0; i < failures; i++) {
      disk.read.mockImplementationOnce(() => {
        throw new Error("/private/path");
      });
    }
    await restoreSingle({ ...selection, item: { ...file, name: "new.txt" } });
    await vi.advanceTimersByTimeAsync(1);
    if (failures === 2) {
      expect(disk.write).not.toHaveBeenCalled();
      expect(await listRestores(scope)).toHaveLength(2);
    }
    expect(disk.write).toHaveBeenCalledOnce();
    expect(
      JSON.stringify([...disk.warn.mock.calls, ...disk.write.mock.calls]),
    ).not.toMatch(/private|sample|\.txt/);
    await restart();
    const [latest, previous] = await listRestores(scope);
    expect(latest).toMatchObject({ label: "new.txt", status: "COMPLETE" });
    expect(previous).toEqual(existing);
  });

  it("keeps activity isolated across account switches even for a moved vault", async () => {
    vi.mocked(fetchVault).mockResolvedValue({ ...task, status: "SUCCESS" });
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    const local = await listRestores(scope);
    const ids = local.map((entry) => entry.id);
    expect(local).toHaveLength(1);
    expect(local[0]).not.toHaveProperty("accountId");
    accounts.selected = "alice";
    expect(await listRestores(scope)).toEqual([]);
    expect(await listRestores({ accountId: "alice" })).toEqual([]);
    await dismissRestores({ accountId: "local", ids });
    await dismissRestores({ accountId: "alice", ids });

    await restoreSingle({ ...selection, accountId: "alice", item: file });
    await vi.advanceTimersByTimeAsync(0);
    const signedIn = await listRestores({ accountId: "alice" });
    expect(signedIn).toHaveLength(1);
    expect(signedIn[0]?.id).not.toBe(local[0]?.id);
    accounts.active = false;
    expect(await listRestores({ accountId: "alice" })).toEqual([]);
    await dismissRestores({
      accountId: "alice",
      ids: signedIn.map((entry) => entry.id),
    });
    await expect(
      restoreDirectory({ ...zip, accountId: "alice" }),
    ).rejects.toThrow("VAULT_NOT_FOUND");
    accounts.active = true;
    expect(await listRestores({ accountId: "alice" })).toEqual(signedIn);
    accounts.selected = "local";
    expect(await listRestores(scope)).toEqual(local);
  });

  it("hides inactive vaults and cannot dismiss a stale selection", async () => {
    vi.mocked(fetchVault).mockResolvedValue({ ...task, status: "SUCCESS" });
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    const before = await listRestores(scope);
    accounts.localVaults = [];
    expect(await listRestores(scope)).toEqual([]);
    await dismissRestores({
      accountId: "local",
      ids: before.map((entry) => entry.id),
    });
    accounts.localVaults = ["vault-a"];
    expect(await listRestores(scope)).toEqual(before);
  });

  it("rejects account or vault mismatches before opening the picker or contacting the vault", async () => {
    await expect(
      restoreSingle({ ...selection, item: file, accountId: "alice" }),
    ).rejects.toThrow("VAULT_NOT_FOUND");
    await expect(
      restoreMultiple({ ...selection, items: [file], vaultId: "vault-c" }),
    ).rejects.toThrow("VAULT_NOT_FOUND");
    await expect(
      restoreDirectory({ ...zip, vaultId: "vault-c" }),
    ).rejects.toThrow("VAULT_NOT_FOUND");
    expect(dialog.showOpenDialog).not.toHaveBeenCalled();
    expect(fetchVault).not.toHaveBeenCalled();
    expect(await listRestores(scope)).toEqual([]);
  });

  it("rechecks ownership after the picker closes", async () => {
    const first = restoreSingle({ ...selection, item: file });
    accounts.selected = "alice";
    await expect(first).rejects.toThrow("VAULT_NOT_FOUND");
    accounts.selected = "local";
    const second = restoreMultiple({ ...selection, items: [file] });
    accounts.localVaults = [];
    await expect(second).rejects.toThrow("VAULT_NOT_FOUND");
    expect(dialog.showOpenDialog).toHaveBeenCalledTimes(2);
    expect(fetchVault).not.toHaveBeenCalled();
  });

  it("only clears IDs that were selected and finished, even while other restores settle", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(null)
      .mockReturnValueOnce(pending);
    await restoreSingle({ ...selection, item: file });
    await vi.advanceTimersByTimeAsync(0);
    await restoreSingle({
      ...selection,
      item: { ...file, name: "pending.txt" },
    });
    await vi.advanceTimersByTimeAsync(0);
    const snapshot = await listRestores(scope);
    expect(snapshot).toMatchObject([
      { status: "RUNNING" },
      { status: "COMPLETE" },
    ]);
    await restoreSingle({ ...selection, item: { ...file, name: "new.txt" } });
    await vi.advanceTimersByTimeAsync(0);
    finish();
    await dismissRestores({
      accountId: "local",
      ids: snapshot.map((entry) => entry.id),
    });
    await vi.advanceTimersByTimeAsync(0);
    await restart();
    expect(await listRestores(scope)).toMatchObject([
      { label: "new.txt", status: "COMPLETE" },
      { label: "pending.txt", status: "COMPLETE" },
    ]);
  });

  it("masks private destinations in errors and skips empty selections", async () => {
    const { checkEmpty } = await import("@electron/restore");
    vi.mocked(readdir).mockRejectedValueOnce(new Error("/private/path"));
    await expect(
      checkEmpty({ directoryPath: "/private/path" }),
    ).rejects.toThrow(/^Could not check restore destination$/);
    vi.mocked(dialog.showOpenDialog).mockRejectedValueOnce(
      new Error("/private/path"),
    );
    await expect(restoreSingle({ ...selection, item: file })).rejects.toThrow(
      /^Could not select restore destination$/,
    );
    expect(await restoreMultiple({ ...selection, items: [] })).toBe(false);
    vi.mocked(dialog.showOpenDialog).mockResolvedValueOnce({
      canceled: false,
      filePaths: [],
    });
    expect(await restoreMultiple({ ...selection, items: [file] })).toBe(false);
    expect(fetchVault).not.toHaveBeenCalled();
    expect(disk.write).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: "FAILED" }, "FAILED"],
    [{ status: "CANCELED" }, "CANCELED"],
    [
      { status: "SUCCESS", counters: { "Ignored Errors": { value: 2 } } },
      "PARTIAL",
    ],
    [
      { status: "SUCCESS", counters: { "Skipped Files": { value: 1 } } },
      "PARTIAL",
    ],
    [{ error: "task not found" }, "UNKNOWN"],
  ] as const)("never reports %j as a full success", async (terminal, status) => {
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce(summary)
      .mockResolvedValueOnce(terminal);
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    const entries = await listRestores(scope);
    expect(entries).toMatchObject([
      { status, progress: 0, finishedAt: Date.now() },
    ]);
    expect(chmod).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await listRestores(scope)).toEqual(entries);
    await dismissRestores({
      accountId: "local",
      ids: entries.map((entry) => entry.id),
    });
    expect(await listRestores(scope)).toEqual([]);
  });

  it("keeps polling while cancellation is pending and never marks it complete", async () => {
    const startedAt = Date.now();
    const counters = { "Restored Files": { value: 1 } };
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce(summary)
      .mockResolvedValueOnce({ ...task, counters })
      .mockResolvedValueOnce({ status: "CANCELING", counters })
      .mockResolvedValueOnce({ status: "CANCELED" });
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    const entries = await listRestores(scope);
    const dismissal = {
      accountId: "local",
      ids: entries.map((entry) => entry.id),
    };
    expect(entries).toMatchObject([{ status: "RUNNING", progress: 0.5 }]);
    expect(entries[0]).not.toHaveProperty("finishedAt");
    await dismissRestores(dismissal);
    expect(await listRestores(scope)).toEqual(entries);
    await vi.advanceTimersByTimeAsync(1000);
    await dismissRestores(dismissal);
    expect(await listRestores(scope)).toMatchObject([
      { status: "CANCELING", progress: 0.5 },
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await listRestores(scope)).toMatchObject([
      {
        status: "CANCELED",
        progress: 0.5,
        startedAt,
        finishedAt: startedAt + 2000,
      },
    ]);
    await dismissRestores(dismissal);
    expect(await listRestores(scope)).toEqual([]);
  });

  it("reserves 100% for confirmed completion even when the reported count exceeds the estimate", async () => {
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce(summary)
      .mockResolvedValueOnce({
        ...task,
        counters: { "Restored Files": { value: 3 } },
      })
      .mockResolvedValueOnce({ status: "SUCCESS" });
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { status: "RUNNING", progress: 0.99 },
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await listRestores(scope)).toMatchObject([
      { status: "COMPLETE", progress: 1 },
    ]);
  });

  it("keeps an unknown total indeterminate and reports a lost status separately from failure", async () => {
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(task)
      .mockRejectedValueOnce(new Error("Cannot read summary"))
      .mockResolvedValueOnce({
        ...task,
        counters: { "Restored Files": { value: 1 } },
      })
      .mockRejectedValueOnce(new Error("Connection lost"));
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { status: "RUNNING", progress: 0 },
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await listRestores(scope)).toMatchObject([
      { status: "UNKNOWN", progress: 0 },
    ]);
  });

  it("preserves folder options and flags a permission error after a successful copy", async () => {
    vi.mocked(fetchVault).mockResolvedValueOnce({ ...task, status: "SUCCESS" });
    vi.mocked(readdir).mockRejectedValueOnce(new Error("No access"));
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await restoreDirectory({
        ...scope,
        objectId: "contents",
        options: {
          type: "UNPACKED",
          directoryPath: "/destination",
          confirmed: true,
        },
      });
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchVault).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({
            fsOutput: expect.objectContaining({
              targetPath: "/destination",
              overwriteFiles: true,
              overwriteDirectories: true,
              overwriteSymlinks: true,
            }),
          }),
        }),
      );
      expect(chmod).toHaveBeenCalledWith("/destination", 0o755);
      expect(await listRestores(scope)).toMatchObject([{ status: "PARTIAL" }]);
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("keeps selected folders non-overwriting and surfaces nested restore errors", async () => {
    vi.mocked(fetchVault).mockResolvedValueOnce({
      ...task,
      status: "SUCCESS",
      counters: { "Ignored Errors": { value: 1 } },
    });
    await restoreSingle({
      ...selection,
      item: { ...file, type: "DIRECTORY", name: "work" },
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchVault).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({
          fsOutput: expect.objectContaining({
            targetPath: join("/sample", "work"),
            overwriteFiles: false,
            overwriteDirectories: false,
            overwriteSymlinks: false,
          }),
        }),
      }),
    );
    expect(await listRestores(scope)).toMatchObject([{ status: "PARTIAL" }]);
  });

  it("treats a rejected file write as a terminal failure", async () => {
    vi.mocked(fetchVault).mockRejectedValueOnce(new Error("Write failed"));
    await restoreSingle({ ...selection, item: file });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status: "FAILED" }]);
  });

  it("reports a published file with cleanup trouble separately from a failed restore", async () => {
    vi.mocked(fetchVault).mockResolvedValueOnce("CLEANUP_NEEDED");
    await restoreSingle({ ...selection, item: file });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { status: "CLEANUP_NEEDED" },
    ]);
  });

  it.each([
    [false, "CLEANUP_NEEDED"],
    [true, "PARTIAL"],
  ] as const)("keeps a cleanup warning unless another selected item failed (failed=%s)", async (failed, status) => {
    vi.mocked(fetchVault).mockResolvedValueOnce("CLEANUP_NEEDED");
    if (failed)
      vi.mocked(fetchVault).mockRejectedValueOnce(new Error("Write failed"));
    else vi.mocked(fetchVault).mockResolvedValueOnce(null);
    await restoreMultiple({
      ...selection,
      items: [file, { ...file, name: "second.txt" }],
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status }]);
  });

  it.each([
    "",
    ".",
    "..",
    "../notes",
    "sub/file",
    "/photo",
    "a\0b",
  ])("rejects a non-component name %j before any file operation", async (name) => {
    await restoreSingle({ ...selection, item: { ...file, name } });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status: "FAILED" }]);
    expect(fileExists).not.toHaveBeenCalled();
    expect(fetchVault).not.toHaveBeenCalled();
    expect(symlink).not.toHaveBeenCalled();
  });

  it.each([
    "..\\file",
    "C:\\file",
    "C:drive",
    "\\\\server\\share",
    "file:stream",
    "CON",
    "nUl.tar.gz",
    "AUX .txt",
    "COM1",
    "LPT³.txt",
    "CONOUT$",
    "report.",
    "report ",
    "name?",
    "name*",
    "name|",
    "name<>",
    'name"',
    "a\tb",
  ])("rejects the unusable Windows name %j before checking any paths", async (name) => {
    vi.mocked(platform).mockReturnValue("win32");
    await restoreSingle({ ...selection, item: { ...file, name } });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status: "FAILED" }]);
    expect(fileExists).not.toHaveBeenCalled();
    expect(fetchVault).not.toHaveBeenCalled();
  });

  it.each([
    ".gitignore",
    "auxiliary",
    "COM10",
    "report 2026 🌿.txt",
  ])("keeps a valid Windows filename %j", async (name) => {
    vi.mocked(platform).mockReturnValue("win32");
    await restoreSingle({ ...selection, item: { ...file, name } });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchVault).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ filePath: join("/sample", name) }),
    );
    expect(await listRestores(scope)).toMatchObject([{ status: "COMPLETE" }]);
  });

  it.each([
    "unusual\\name",
    "CON",
    "LPT¹.txt",
    "trailing ",
    "report.",
    "notes:a?b",
    "a\tb",
  ])("preserves the valid Unix filename %j", async (name) => {
    await restoreSingle({ ...selection, item: { ...file, name } });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchVault).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ filePath: join("/sample", name) }),
    );
    expect(await listRestores(scope)).toMatchObject([{ status: "COMPLETE" }]);
  });

  it("skips unusable folder and link names in a batch while keeping duplicate handling for valid files", async () => {
    vi.mocked(platform).mockReturnValue("win32");
    vi.mocked(fileExists)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    await restoreMultiple({
      ...selection,
      items: [
        { ...file, name: "..\\folder", type: "DIRECTORY" },
        { ...file, name: "..\\link", type: "SYMLINK" },
        file,
      ],
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(fileExists).toHaveBeenCalledTimes(2);
    expect(fetchVault).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({ filePath: join("/sample", "notes (1).txt") }),
    );
    expect(symlink).not.toHaveBeenCalled();
    expect(await listRestores(scope)).toMatchObject([{ status: "PARTIAL" }]);
  });

  it("does not claim to have restored a link without a target", async () => {
    vi.mocked(fetchVault).mockResolvedValueOnce("");
    await restoreSingle({ ...selection, item: { ...file, type: "SYMLINK" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(symlink).not.toHaveBeenCalled();
    expect(await listRestores(scope)).toMatchObject([{ status: "FAILED" }]);
  });

  it("waits for all selected items and counts settled items instead of queued requests", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    vi.mocked(fetchVault)
      .mockRejectedValueOnce(new Error("Write failed"))
      .mockReturnValueOnce(pending);
    await restoreMultiple({
      ...selection,
      items: [file, { ...file, name: "second.txt" }],
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { status: "RUNNING", progress: 0.5 },
    ]);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status: "PARTIAL" }]);
  });

  it("does not create a restore when the destination picker is canceled", async () => {
    vi.mocked(dialog.showOpenDialog).mockResolvedValueOnce({
      canceled: true,
      filePaths: [],
    });
    expect(await restoreSingle({ ...selection, item: file })).toBe(false);
    expect(await listRestores(scope)).toEqual([]);
    expect(fetchVault).not.toHaveBeenCalled();
  });
});

describe("splitFileName", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('splits "photo.jpg" into baseName and extension', () => {
    expect(splitFileName("photo.jpg")).toEqual({
      baseName: "photo",
      extension: "jpg",
    });
  });

  it('splits "archive.tar.gz" keeping compound base name', () => {
    expect(splitFileName("archive.tar.gz")).toEqual({
      baseName: "archive.tar",
      extension: "gz",
    });
  });

  it('handles "README" with no extension', () => {
    expect(splitFileName("README")).toEqual({
      baseName: "README",
      extension: "",
    });
  });

  it('handles ".gitignore" as empty baseName with extension', () => {
    expect(splitFileName(".gitignore")).toEqual({
      baseName: "",
      extension: "gitignore",
    });
  });

  it('splits "file.name.with.dots.txt" correctly', () => {
    expect(splitFileName("file.name.with.dots.txt")).toEqual({
      baseName: "file.name.with.dots",
      extension: "txt",
    });
  });
});

describe("generateDuplicateName", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("generates duplicate name with extension", () => {
    expect(generateDuplicateName("photo", "jpg", 1)).toBe("photo (1).jpg");
  });

  it("generates duplicate name with higher counter", () => {
    expect(generateDuplicateName("photo", "jpg", 2)).toBe("photo (2).jpg");
  });

  it("generates duplicate name without extension", () => {
    expect(generateDuplicateName("README", "", 1)).toBe("README (1)");
  });

  it("generates duplicate name with compound base name", () => {
    expect(generateDuplicateName("archive.tar", "gz", 3)).toBe(
      "archive.tar (3).gz",
    );
  });
});

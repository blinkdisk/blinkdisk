import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_VAULT_OPTIONS } from "@blinkdisk/constants/vault";
import { generateId } from "@blinkdisk/utils/id";
import { globalVaultDirectory } from "@electron/path";
import { restoreDirectory } from "@electron/restore";
import { activeVaultIds, queueRestore } from "@electron/restore-history";
import { fetchVault } from "@electron/vault/fetch";
import {
  connectVault,
  createVault,
  getVault,
  stopAllVaults,
} from "@electron/vault/manage";
import { waitForVaultStop } from "@electron/vault/stop";
import { validateVaultConfig } from "@electron/vault/validate";
import { app } from "electron";

vi.mock("@electron/restore-history", () => ({
  activeVaultIds: vi.fn(),
  queueRestore: vi.fn(),
  listRestores: vi.fn(),
  dismissRestores: vi.fn(),
}));
vi.mock("electron", () => ({ app: { isPackaged: false, getPath: vi.fn() } }));
vi.mock("@electron/backup-notifications", () => ({
  handleBackupEvent: vi.fn(),
}));
vi.mock("@electron/cache", () => ({ getAccountCache: () => [] }));
vi.mock("@electron/db", () => ({ collections: {} }));
vi.mock("@electron/log", () => ({ log: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("@electron/password", () => ({ clearPasswordCache: vi.fn() }));
vi.mock("@electron/profile", () => ({
  getHostName: () => "Backup Computer",
  getUserName: () => "test",
}));
vi.mock("@electron/window", () => ({ sendWindow: vi.fn() }));

it.skipIf(!process.env.BLINKDISK_CORE_PATH)(
  "backs up a draft source and restores it after importing into a fresh Core process",
  async () => {
    const dir = await mkdtemp(join(tmpdir(), "blinkdisk-core-"));
    const id = generateId("Vault");
    const imported = generateId("Vault");
    const provider = "INTERNAL_DRIVE";
    const config = { path: join(dir, "repo") };
    const password = randomUUID();
    const name = "Integration";
    const path = join(dir, "source");
    const content = "BlinkDisk LZ4 round trip\n".repeat(8192);
    const search = { host: "Backup Computer", userName: "test", path };
    const policy = { name: "Documents", initialSourceType: "directory" };

    try {
      vi.mocked(app.getPath).mockReturnValue(dir);
      for (const key of [
        "HOME",
        "USERPROFILE",
        "APPDATA",
        "LOCALAPPDATA",
        "XDG_CACHE_HOME",
        "XDG_CONFIG_HOME",
      ])
        vi.stubEnv(key, dir);
      vi.stubEnv("KOPIA_USE_KEYRING", "false");
      await mkdir(globalVaultDirectory(), { recursive: true });
      await mkdir(path);
      await mkdir(config.path);
      await writeFile(join(path, "example.txt"), content);

      const created = await createVault({
        vault: {
          id,
          provider,
          config,
          name,
          password,
          options: DEFAULT_VAULT_OPTIONS,
        },
        globalPolicy: { compression: { compressorName: "lz4" } },
        userPolicy: { scheduling: { manual: true } },
      });
      expect(created).toMatchObject({ connected: true });
      const vault = getVault(id);
      const change = { mode: "scheduled", sequence: 1 };
      expect(
        await fetchVault(vault, {
          method: "POST",
          path: "/api/v1/control/backup-pause",
          variant: "main",
          data: change,
        }),
      ).toMatchObject(change);
      expect(
        await fetchVault(vault, {
          method: "GET",
          path: "/api/v1/repo/maintenance",
        }),
      ).toMatchObject({ thisComputer: true, coordinated: false });

      for (const endpoint of [
        "/api/v1/policy/draft",
        "/api/v1/policy/draft/activate",
      ]) {
        expect(
          await fetchVault(vault, {
            method: "POST",
            path: endpoint,
            search,
            data: policy,
          }),
        ).toEqual({});
      }
      const upload = (await fetchVault(vault, {
        method: "POST",
        path: "/api/v1/sources/upload",
        search,
        data: {},
      })) as { sources: Record<string, { success: boolean }> };
      expect(Object.values(upload.sources)).toMatchObject([{ success: true }]);
      await vi.waitFor(
        async () => {
          expect(
            await fetchVault(vault, {
              method: "GET",
              path: "/api/v1/snapshots",
              search,
            }),
          ).toMatchObject({ snapshots: [{ rootID: expect.any(String) }] });
        },
        { timeout: 15_000 },
      );

      stopAllVaults();
      await waitForVaultStop(id);
      expect(vault.server.process.exitCode).toBe(0);
      const expectedUniqueID = btoa(id);
      expect(
        await validateVaultConfig({
          type: provider,
          config,
          password,
          probeOnly: true,
        }),
      ).toMatchObject({ uniqueID: expectedUniqueID });
      expect(
        await connectVault({
          id: imported,
          provider,
          config,
          name,
          password,
          expectedUniqueID,
        }),
      ).toMatchObject({ connected: true, uniqueID: expectedUniqueID });

      const reopened = getVault(imported);
      const { snapshots } = (await fetchVault(reopened, {
        method: "GET",
        path: "/api/v1/snapshots",
        search,
      })) as { snapshots: { rootID: string }[] };
      const targetPath = join(dir, "restored");
      const snapshot = snapshots[0];
      if (!snapshot) throw new Error("Missing snapshot after import");
      vi.mocked(activeVaultIds).mockReturnValue(new Set([imported]));
      await restoreDirectory({
        accountId: "test",
        vaultId: imported,
        objectId: snapshot.rootID,
        options: {
          type: "UNPACKED",
          directoryPath: targetPath,
          confirmed: true,
        },
      });
      const restore = vi.mocked(queueRestore).mock.lastCall?.[2];
      expect(await restore?.(vi.fn())).toBe("COMPLETE");
      expect(await readFile(join(targetPath, "example.txt"), "utf8")).toBe(
        content,
      );
    } finally {
      try {
        stopAllVaults();
        await Promise.all([id, imported, "temporary"].map(waitForVaultStop));
      } finally {
        vi.unstubAllEnvs();
        await rm(dir, { recursive: true, force: true });
      }
    }
  },
  90_000,
);

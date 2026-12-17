import { sentryPrivacy } from "@electron/sentry-privacy";
import * as Sentry from "@sentry/electron/renderer";

Sentry.init({
  ...sentryPrivacy,
  enabled: process.env.NODE_ENV !== "development",
});

import { setupRenderer } from "@better-auth/electron/preload";
import { setupSignalDBPreload } from "@blinkdisk/signaldb-electron/preload";

setupRenderer();
setupSignalDBPreload(ipcRenderer, contextBridge);

import type {
  getAccount,
  logout,
  openAuth,
  tryAuthenticateToken,
  updateAccount,
} from "@electron/auth";
import type { getBackupNotifications } from "@electron/backup-notifications";
import type {
  BackupPausePreferences,
  BackupPauseState,
} from "@electron/backup-pause";
import type { readClipboard } from "@electron/clipboard";
import type { syncAccount } from "@electron/db/sync";
import type {
  decryptVaultConfig,
  encryptVaultConfig,
} from "@electron/encryption";
import type { sourceType, suggestedFolders } from "@electron/fs";
import type { BackupNotificationPermission } from "@electron/notification-permission";
import type { getPasswordCache, setPasswordCache } from "@electron/password";
import type {
  checkEmpty,
  dismissRestores,
  listRestores,
  restoreDirectory,
  restoreMultiple,
  restoreSingle,
} from "@electron/restore";
import type { sshKeyscan } from "@electron/ssh";
import type {
  AccountStorageSchema,
  GlobalStorageSchema,
} from "@electron/store";
import type { UpdateStatus } from "@electron/updater";
import type {
  connectVault,
  createVault,
  getVault,
  getVaultStatus,
  retryVault,
  rollbackVaultImport,
} from "@electron/vault/manage";
import type { validateVaultConfig } from "@electron/vault/validate";
import {
  contextBridge,
  type IpcRendererEvent,
  ipcRenderer,
  type OpenDialogOptions,
  type OpenDialogReturnValue,
  type SaveDialogOptions,
  type SaveDialogReturnValue,
  webFrame,
  webUtils,
} from "electron";

ipcRenderer.setMaxListeners(240);

function listener<Payload>(event: string) {
  return (callback: (payload: Payload) => void) => {
    function handler(_: IpcRendererEvent, payload: Payload) {
      callback(payload);
    }

    ipcRenderer.on(event, handler);

    return () => {
      ipcRenderer.off(event, handler);
    };
  };
}

const api = {
  backupPause: {
    get: () =>
      ipcRenderer.invoke("backupPause.get") as Promise<BackupPauseState>,
    set: (patch: Partial<BackupPausePreferences>) =>
      ipcRenderer.invoke("backupPause.set", patch) as Promise<BackupPauseState>,
    change: listener<BackupPauseState>("backupPause.change"),
  },
  app: {
    version: () => ipcRenderer.invoke("app.version") as Promise<string>,
    getStartAtLogin: () =>
      ipcRenderer.invoke("app.getStartAtLogin") as Promise<boolean>,
    setStartAtLogin: (enabled: boolean) =>
      ipcRenderer.invoke("app.setStartAtLogin", enabled) as Promise<boolean>,
  },
  window: {
    reload: () => ipcRenderer.send("window.reload"),
    console: () => ipcRenderer.send("window.console"),
    setProgressBar: (progress: number) =>
      ipcRenderer.send("window.setProgressBar", progress),
  },
  store: {
    get: (
      key?:
        | keyof GlobalStorageSchema
        | `accounts.${string}.${keyof AccountStorageSchema}`,
    ) => ipcRenderer.sendSync("store.get", key) as unknown,
    set: setStorage,
    change: listener<void>("store.change"),
    clear: () => ipcRenderer.invoke("store.clear") as Promise<void>,
  },
  space: {
    update: listener<{
      vaultId: string;
      space: {
        used: number;
        capacity: number;
      };
    }>("space.update"),
  },
  backupNotifications: {
    permission: () =>
      ipcRenderer.invoke(
        "backupNotifications.permission",
      ) as Promise<BackupNotificationPermission>,
    requestPermission: () =>
      ipcRenderer.invoke(
        "backupNotifications.requestPermission",
      ) as Promise<BackupNotificationPermission>,
    openSettings: () =>
      ipcRenderer.invoke("backupNotifications.openSettings") as Promise<void>,
    get: () =>
      ipcRenderer.invoke("backupNotifications.get") as Promise<
        ReturnType<typeof getBackupNotifications>
      >,
    set: (
      key: keyof ReturnType<typeof getBackupNotifications>,
      enabled: boolean,
    ) =>
      ipcRenderer.invoke("backupNotifications.set", key, enabled) as Promise<
        ReturnType<typeof getBackupNotifications>
      >,
  },
  clipboard: {
    read: () =>
      ipcRenderer.invoke("clipboard.read") as Promise<
        ReturnType<typeof readClipboard>
      >,
  },
  zoom: (level: number) => webFrame.setZoomFactor(level),
  os: {
    hostName: (vaultId?: string) =>
      ipcRenderer.sendSync("os.hostName", vaultId) as string,
    userName: (vaultId?: string) =>
      ipcRenderer.sendSync("os.userName", vaultId) as string,
    platform: () => ipcRenderer.sendSync("os.platform") as string,
  },
  path: {
    basename: (path: string) =>
      ipcRenderer.invoke("path.basename", path) as Promise<string>,
    dirname: (path: string) =>
      ipcRenderer.invoke("path.dirname", path) as Promise<string>,
  },
  dialog: {
    open: (options: OpenDialogOptions) =>
      ipcRenderer.invoke(
        "dialog.open",
        options,
      ) as Promise<OpenDialogReturnValue>,
    save: (options: SaveDialogOptions & { defaultFileName?: string }) =>
      ipcRenderer.invoke(
        "dialog.save",
        options,
      ) as Promise<SaveDialogReturnValue>,
  },
  fs: {
    folderSize: (path: string) =>
      ipcRenderer.invoke("fs.folderSize", path) as Promise<number>,
    sourceType: (path: string) =>
      ipcRenderer.invoke("fs.sourceType", path) as Promise<
        Awaited<ReturnType<typeof sourceType>>
      >,
    sourceSize: (path: string) =>
      ipcRenderer.invoke("fs.sourceSize", path) as Promise<number>,
    suggestedFolders: () =>
      ipcRenderer.invoke("fs.suggestedFolders") as ReturnType<
        typeof suggestedFolders
      >,
    getPathFromFile: (file: File) => webUtils.getPathForFile(file),
  },
  vault: {
    validate: (payload: Parameters<typeof validateVaultConfig>[0]) =>
      ipcRenderer.invoke("vault.validate", payload) as Promise<
        ReturnType<typeof validateVaultConfig>
      >,
    create: (payload: Parameters<typeof createVault>[0]) =>
      ipcRenderer.invoke("vault.create", payload) as ReturnType<
        typeof createVault
      >,
    connect: (payload: Parameters<typeof connectVault>[0]) =>
      ipcRenderer.invoke("vault.connect", payload) as Promise<
        Awaited<ReturnType<typeof connectVault>>
      >,
    rollbackImport: (id: string) =>
      ipcRenderer.invoke("vault.rollbackImport", id) as ReturnType<
        typeof rollbackVaultImport
      >,
    status: (payload: Parameters<typeof getVault>[0]) =>
      ipcRenderer.invoke("vault.status", payload) as Promise<
        ReturnType<typeof getVaultStatus>
      >,
    retry: (id: Parameters<typeof retryVault>[0]) =>
      ipcRenderer.invoke("vault.retry", id) as ReturnType<typeof retryVault>,
    config: {
      encrypt: (payload: Parameters<typeof encryptVaultConfig>[0]) =>
        ipcRenderer.invoke("vault.config.encrypt", payload),
      decrypt: (payload: Parameters<typeof decryptVaultConfig>[0]) =>
        ipcRenderer.invoke("vault.config.decrypt", payload),
    },
    password: {
      set: (payload: Parameters<typeof setPasswordCache>[0]) =>
        ipcRenderer.invoke("vault.password.set", payload) as Promise<
          ReturnType<typeof setPasswordCache>
        >,
      get: (payload: Parameters<typeof getPasswordCache>[0]) =>
        ipcRenderer.invoke("vault.password.get", payload) as Promise<
          ReturnType<typeof getPasswordCache>
        >,
    },
    restore: {
      single: (payload: Parameters<typeof restoreSingle>[0]) =>
        ipcRenderer.invoke("vault.restore.single", payload) as ReturnType<
          typeof restoreSingle
        >,
      multiple: (payload: Parameters<typeof restoreMultiple>[0]) =>
        ipcRenderer.invoke("vault.restore.multiple", payload) as ReturnType<
          typeof restoreMultiple
        >,
      directory: (payload: Parameters<typeof restoreDirectory>[0]) =>
        ipcRenderer.invoke("vault.restore.directory", payload) as ReturnType<
          typeof restoreDirectory
        >,
      list: (payload: Parameters<typeof listRestores>[0]) =>
        ipcRenderer.invoke("vault.restore.list", payload) as ReturnType<
          typeof listRestores
        >,
      dismiss: (payload: Parameters<typeof dismissRestores>[0]) =>
        ipcRenderer.invoke("vault.restore.dismiss", payload) as ReturnType<
          typeof dismissRestores
        >,
      checkEmpty: (payload: Parameters<typeof checkEmpty>[0]) =>
        ipcRenderer.invoke("vault.restore.checkEmpty", payload) as ReturnType<
          typeof checkEmpty
        >,
    },
  },
  shell: {
    open: {
      file: (path: string) => ipcRenderer.invoke("shell.open.file", path),
      folder: (path: string) => ipcRenderer.invoke("shell.open.folder", path),
      browser: (url: string) => ipcRenderer.invoke("shell.open.browser", url),
    },
  },
  deeplink: {
    onOpen: listener<{ event: string }>("deeplink.onOpen"),
  },
  ssh: {
    keyscan: (form: Parameters<typeof sshKeyscan>[0]) =>
      ipcRenderer.invoke("ssh.keyscan", form) as ReturnType<typeof sshKeyscan>,
  },
  update: {
    change: listener<UpdateStatus>("update.available"),
    status: () => ipcRenderer.invoke("update.status") as Promise<UpdateStatus>,
    retry: (version: string) =>
      ipcRenderer.invoke("update.retry", version) as Promise<void>,
    install: (version: string) =>
      ipcRenderer.invoke("update.install", version) as Promise<void>,
  },
  auth: {
    open: (...args: Parameters<typeof openAuth>) =>
      ipcRenderer.invoke("auth.open", ...args) as ReturnType<typeof openAuth>,
    dismiss: (attemptId: string) => ipcRenderer.send("auth.dismiss", attemptId),
    logout: (accountId: string) =>
      ipcRenderer.invoke("auth.logout", accountId) as Promise<
        ReturnType<typeof logout>
      >,
    token: (payload: Parameters<typeof tryAuthenticateToken>[0]) =>
      ipcRenderer.invoke("auth.token", payload) as Promise<
        ReturnType<typeof tryAuthenticateToken>
      >,
    account: {
      update: (payload: Parameters<typeof updateAccount>[0]) =>
        ipcRenderer.invoke("auth.account.update", payload) as Promise<
          ReturnType<typeof updateAccount>
        >,
      get: (accountId: string) =>
        ipcRenderer.invoke("auth.account.get", accountId) as Promise<
          ReturnType<typeof getAccount>
        >,
    },
    onAccountAdd: listener<{ accountId: string; attemptId: string }>(
      "auth.onAccountAdd",
    ),
  },
  sync: {
    account: (payload: Parameters<typeof syncAccount>[0]) =>
      ipcRenderer.invoke("sync.account", payload) as Promise<
        ReturnType<typeof syncAccount>
      >,
  },
};

function setStorage<
  K extends
    | keyof GlobalStorageSchema
    | `accounts.${string}.${keyof AccountStorageSchema}`,
>(key: K, value: unknown): Promise<void> {
  return ipcRenderer.invoke("store.set", key, value);
}

contextBridge.exposeInMainWorld("electron", api);

export type ElectronAPI = typeof api;

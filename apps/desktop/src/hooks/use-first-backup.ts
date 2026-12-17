import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import {
  type FirstBackupStage,
  setFirstBackup,
} from "@desktop/hooks/state/use-onboarding";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { invalidateVaultSources } from "@desktop/lib/invalidate-vault-sources";
import {
  folderPathKey,
  isOnboardingActive,
  type OnboardingFolder,
  type OnboardingRecord,
} from "@desktop/lib/onboarding";
import { kopiaParamsFromProfile, profileFromParts } from "@desktop/lib/profile";
import { vaultApi } from "@desktop/lib/vault";
import { useQueryClient } from "@tanstack/react-query";
import { usePostHog } from "posthog-js/react";
import { useCallback } from "react";

const VAULT_START_TIMEOUT = 120_000;
const VAULT_POLL_INTERVAL = 500;
const starting = new Set<string>();

async function waitForVault(vaultId: string, retry: boolean) {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timeout = setTimeout(
      () => reject(new Error("VAULT_START_TIMEOUT")),
      VAULT_START_TIMEOUT,
    );
  });
  let retried = false;

  try {
    while (true) {
      const vault = await Promise.race([
        expired,
        window.electron.vault.status(vaultId),
      ]);
      if (vault?.status === "RUNNING") return;
      if (vault?.status === "FAILED") {
        if (!retry || retried) throw new Error("VAULT_FAILED");
        retried = true;
        await Promise.race([expired, window.electron.vault.retry(vaultId)]);
      }

      await new Promise((resolve) => setTimeout(resolve, VAULT_POLL_INTERVAL));
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function registerFolders(
  vaultId: string,
  folders: OnboardingFolder[],
  params: ReturnType<typeof kopiaParamsFromProfile>,
) {
  const client = vaultApi(vaultId);
  const { data } = await client.get<{
    sources: Pick<CoreSourceItem, "source" | "status">[];
  }>("/api/v1/sources", { params });
  const existing = new Map(
    data.sources.map((item) => [folderPathKey(item.source.path), item]),
  );
  const failedPaths: string[] = [];
  const ready: string[] = [];

  for (const folder of folders) {
    // Posting an existing source overwrites its policy, including exclusions.
    const source = existing.get(folderPathKey(folder.path));
    if (source) {
      if (source.status !== "UPLOADING" && source.status !== "PENDING")
        ready.push(source.source.path);
      continue;
    }

    try {
      await client.post("/api/v1/sources", {
        path: folder.path,
        createSnapshot: false,
        policy: {
          name: folder.name,
          emoji: folder.emoji,
          initialSourceType: "directory",
        },
      });
      ready.push(folder.path);
    } catch {
      failedPaths.push(folder.path);
    }
  }

  await window.electron.store.set("onboarding.failedPaths", failedPaths);
  if (failedPaths.length === folders.length)
    throw new Error("NO_FOLDERS_ADDED");

  return { failedPaths, ready, newProfile: !existing.size };
}

export function useFirstBackup() {
  const posthog = usePostHog();
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();

  const startFirstBackup = useCallback(
    async (vaultId: string, selection: OnboardingFolder[], retry = false) => {
      if (starting.has(vaultId)) return;
      starting.add(vaultId);
      let stage: FirstBackupStage = "VAULT";
      try {
        const folders = [
          ...new Map(
            selection
              .filter((folder) => folder.selected)
              .map((folder) => [folderPathKey(folder.path), folder]),
          ).values(),
        ];
        const record = window.electron.store.get("onboarding") as
          | OnboardingRecord
          | undefined;
        if (!isOnboardingActive(record)) return;
        setFirstBackup({ status: "PENDING", stage });
        // On interruption, reconcile these paths with the vault before offering a retry.
        await window.electron.store.set("onboarding", {
          ...record,
          vaultId,
          failedPaths: folders.map((folder) => folder.path),
        });
        const profile = profileFromParts({
          hostName: window.electron.os.hostName(vaultId),
          userName: window.electron.os.userName(vaultId),
        });
        if (!profile || !folders.length) throw new Error("NOTHING_TO_BACK_UP");
        await waitForVault(vaultId, retry);

        stage = "FOLDERS";
        setFirstBackup({ status: "PENDING", stage });
        const params = kopiaParamsFromProfile(profile);
        const { failedPaths, ready, newProfile } = await registerFolders(
          vaultId,
          folders,
          params,
        );

        stage = "UPLOAD";
        setFirstBackup({ status: "PENDING", stage });
        const client = vaultApi(vaultId);
        try {
          if (newProfile) {
            await client.post("/api/v1/sources/upload", {}, { params });
          } else {
            // A connected vault may also contain folders the user didn't choose.
            for (const path of ready)
              await client.post(
                "/api/v1/sources/upload",
                {},
                { params: { ...params, path } },
              );
          }
        } finally {
          // Registered folders remain in the vault even when starting the upload fails.
          await invalidateVaultSources(queryClient, queryKeys, vaultId, {
            policies: true,
          });
        }

        posthog.capture("onboarding_backup_start", {
          vaultId,
          folders: folders.length - failedPaths.length,
          failed: failedPaths.length,
        });
        setFirstBackup({ status: "STARTED", stage });
      } catch {
        // Raw filesystem errors can include private paths.
        posthog.capture("onboarding_backup_failed", { vaultId, reason: stage });
        setFirstBackup({ status: "ERROR", stage });
      } finally {
        starting.delete(vaultId);
      }
    },
    [posthog, queryClient, queryKeys],
  );

  return { startFirstBackup };
}

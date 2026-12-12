import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { Artwork } from "@desktop/components/artwork";
import { HistoryPage } from "@desktop/components/backups/history-page";
import { BackupPreview } from "@desktop/components/backups/preview";
import { DirectoryBreadcrumb } from "@desktop/components/directories/breadcrumb";
import { DirectoryMount } from "@desktop/components/directories/mount";
import { DirectoryTable } from "@desktop/components/directories/table";
import { VaultRestores } from "@desktop/components/vaults/restores";
import { useStartMount } from "@desktop/hooks/mutations/core/use-start-mount";
import { useStartRestore } from "@desktop/hooks/mutations/core/use-start-restore";
import { useDirectory } from "@desktop/hooks/queries/core/use-directory";
import { useMount } from "@desktop/hooks/queries/core/use-mount";
import { usePlatform } from "@desktop/hooks/queries/use-platform";
import { useRestoreDirectoryDialog } from "@desktop/hooks/state/use-restore-directory-dialog";
import { useBackup } from "@desktop/hooks/use-backup";
import { useSource } from "@desktop/hooks/use-source";
import { createFileRoute } from "@tanstack/react-router";
import type { RowSelectionState } from "@tanstack/react-table";
import { CloudDownloadIcon, FolderOpenIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";

export const Route = createFileRoute(
  "/$accountId/$vaultId/$sourceId/$backupId/$directoryId/",
)({
  component: RouteComponent,
  validateSearch: z.object({
    path: z
      .object({
        objectId: z.string(),
        name: z.string(),
      })
      .array()
      .optional(),
  }),
});

function RouteComponent() {
  const { t } = useAppTranslation("directory");
  const { path } = Route.useSearch();
  const { accountId, vaultId, sourceId, backupId, directoryId } =
    Route.useParams();
  const sourceQuery = useSource();
  const backupQuery = useBackup();
  const { data: source } = sourceQuery;
  const { data: backup } = backupQuery;
  const canBrowse = !!source && !!backup;
  const { data: entries, isError, refetch } = useDirectory(canBrowse);
  const directory = canBrowse ? entries : undefined;
  const { data: mount } = useMount(backup?.rootID);
  const { data: platform } = usePlatform();
  const { openRestoreDirectory, setIsOpen: setRestoreOpen } =
    useRestoreDirectoryDialog();
  const { mutate: startMount, isPending: isStartMountPending } = useStartMount(
    backup?.rootID,
    mount,
  );
  const { mutate: startRestore, isPending: isStartingRestore } =
    useStartRestore();

  const [selection, setSelection] = useState<RowSelectionState>({});
  useEffect(() => {
    setSelection({});
    return () => setRestoreOpen(false);
  }, [
    accountId,
    vaultId,
    sourceId,
    backupId,
    directoryId,
    canBrowse,
    setRestoreOpen,
  ]);
  const selectedIds = useMemo(
    () => Object.keys(selection).filter((id) => selection[id]),
    [selection],
  );

  function restore() {
    if (!source || !backup || !directory) return;
    if (!selectedIds.length || selectedIds.length === directory?.length) {
      openRestoreDirectory({ directoryId, path, source, backup });
      return;
    }

    const selected = directory.filter(({ id }) => selection[id]);
    if (selected.length === 1 && selected[0]) {
      startRestore({ variant: "single", item: selected[0] });
    } else if (selected.length > 1) {
      startRestore({ variant: "multiple", items: selected });
    }
  }

  return (
    <HistoryPage source={sourceQuery} backup={backupQuery}>
      <header className="mb-6 flex shrink-0 items-center justify-between gap-4 compact:mb-4">
        {backup && source ? (
          <BackupPreview backup={backup} source={source} />
        ) : (
          <Skeleton width={180} height={48} />
        )}
        <div className="flex items-center gap-2.5">
          <Button
            onClick={() => startMount()}
            title={t("table.mount.open.description")}
            disabled={!backup}
            loading={isStartMountPending}
            className="px-4"
            variant="secondary"
          >
            <FolderOpenIcon />
            {t(
              `table.mount.open.${
                platform === "windows"
                  ? "windows"
                  : platform === "macos"
                    ? "macos"
                    : "other"
              }`,
            )}
          </Button>
          <Button
            onClick={restore}
            disabled={!backup || !directory}
            loading={isStartingRestore}
            className="px-4"
          >
            <CloudDownloadIcon />
            {selectedIds.length
              ? t("table.restore.selected", { count: selectedIds.length })
              : t("table.restore.folder")}
          </Button>
        </div>
      </header>
      <VaultRestores />
      {mount && backup && (
        <DirectoryMount mount={mount} rootId={backup.rootID} />
      )}
      {canBrowse && isError && !directory ? (
        <>
          <DirectoryBreadcrumb rootId={backup?.rootID} path={path} />
          <div className="my-auto flex flex-col items-center gap-4 py-8">
            <Artwork name="lantern" className="size-20" />
            <h2 className="text-xl font-semibold">{t("table.error.title")}</h2>
            <Button variant="secondary" onClick={() => refetch()}>
              {t("table.error.retry")}
            </Button>
          </div>
        </>
      ) : (
        <DirectoryTable
          directoryId={directoryId}
          items={directory}
          selection={selection}
          selectedIds={selectedIds}
          onSelectionChange={setSelection}
          breadcrumb={
            <DirectoryBreadcrumb rootId={backup?.rootID} path={path} />
          }
        />
      )}
    </HistoryPage>
  );
}

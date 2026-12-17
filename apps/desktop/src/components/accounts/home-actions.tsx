import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { Button } from "@blinkdisk/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@blinkdisk/ui/dropdown-menu";
import {
  BackupAllButton,
  ResumeBackups,
} from "@desktop/components/backups/pause";
import { ProviderArt } from "@desktop/components/vaults/provider-art";
import { useHomeBackup } from "@desktop/hooks/mutations/core/use-home-backup";
import type { useBackupHealth } from "@desktop/hooks/queries/use-backup-health";
import { useNavigate } from "@tanstack/react-router";
import { CloudUploadIcon, HardDriveUploadIcon, PlusIcon } from "lucide-react";

type Props = {
  vaults: ZVaultType[];
  queries: ReturnType<typeof useBackupHealth>["queries"];
  localOnly: boolean;
  network: boolean;
  paused?: boolean;
};

export function HomeActions({
  vaults,
  queries,
  localOnly,
  network,
  paused,
}: Props) {
  const { t } = useAppTranslation("vault");
  const navigate = useNavigate({ from: "/$accountId" });
  const { hasSources, isBusy, backUpAll } = useHomeBackup(vaults, queries);
  const chooseVault = (vaultId: string) =>
    navigate({
      to: "/$accountId/$vaultId",
      params: { vaultId },
      search: { addSource: true },
    });
  const multiple = vaults.length > 1;
  const checking = queries.some((query) => query.isPending);
  const showBackup = hasSources || isBusy || checking;
  const UploadIcon = localOnly ? HardDriveUploadIcon : CloudUploadIcon;
  const add = (
    <Button
      variant={showBackup || paused ? "secondary" : "default"}
      className="h-10 px-4 compact:px-3"
      onClick={
        multiple ? undefined : () => vaults[0] && chooseVault(vaults[0].id)
      }
    >
      <PlusIcon />
      {t("overview.sources.addSource")}
    </Button>
  );
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      {multiple ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={add} />
          <DropdownMenuContent
            className="ph-no-capture ph-mask w-72"
            align="start"
          >
            <p className="text-muted-foreground px-3 py-2 text-xs font-medium">
              {t("home.chooseVault")}
            </p>
            {vaults.map(({ id, name, provider }) => (
              <DropdownMenuItem
                key={id}
                onClick={() => chooseVault(id)}
                className="gap-3 px-3 py-2"
              >
                <ProviderArt provider={provider} className="size-7" />
                <span className="grid min-w-0 gap-0.5">
                  <span className="truncate font-medium" title={name}>
                    {name}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    {t(
                      `providers.${resolveStorageProviderType(provider)}.name`,
                    )}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        add
      )}
      {paused ? (
        <ResumeBackups className="h-10 compact:px-3" network={network} />
      ) : showBackup ? (
        <BackupAllButton
          onClick={backUpAll}
          disabled={checking}
          busy={isBusy}
          title={t("home.backupScope")}
          icon={<UploadIcon />}
        />
      ) : null}
    </div>
  );
}

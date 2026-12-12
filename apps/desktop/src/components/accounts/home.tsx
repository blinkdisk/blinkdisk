import { getStorageProvider } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { Button } from "@blinkdisk/ui/button";
import { cn } from "@blinkdisk/utils/class";
import { HealthCard } from "@desktop/components/accounts/health-card";
import { Artwork } from "@desktop/components/artwork";
import { SourceCard } from "@desktop/components/sources/card";
import { VaultCard } from "@desktop/components/vaults/card";
import { useSync } from "@desktop/hooks/mutations/use-sync";
import { useBackupHealth } from "@desktop/hooks/queries/use-backup-health";
import { useVaultList } from "@desktop/hooks/queries/use-vault-list";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useNewVault } from "@desktop/hooks/use-new-vault";
import { useRelativeTime } from "@desktop/hooks/use-relative-time";
import type { VaultHealth } from "@desktop/lib/backup-health";
import { formatSize } from "@desktop/lib/number";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, PlusIcon, RefreshCwIcon } from "lucide-react";

export function AccountHome() {
  const { t } = useAppTranslation("vault");
  const { isOnlineAccount } = useAccountId();
  const createVault = useNewVault();
  const { mutate: sync, isPending: isSyncing } = useSync();
  const { data: vaults } = useVaultList();
  const { summary, queries } = useBackupHealth(vaults);

  const actions = (
    <div className="flex items-center gap-2.5">
      {isOnlineAccount && (
        <Button
          variant="secondary"
          className="size-10"
          size="icon"
          onClick={() => sync()}
          disabled={isSyncing}
          title={t("noVaults.refresh")}
          aria-label={t("noVaults.refresh")}
        >
          <RefreshCwIcon
            className={cn("size-4", isSyncing && "animate-spin")}
          />
        </Button>
      )}
      <Button onClick={createVault} className="h-10 px-4">
        <PlusIcon />
        {t("home.createVault")}
      </Button>
    </div>
  );

  if (vaults?.length === 0) {
    return (
      <div className="relative isolate flex min-h-0 flex-1 overflow-y-auto">
        <div
          className="scene-valley pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[66%] bg-bottom opacity-80 [mask-image:linear-gradient(transparent,black_100%)]"
          aria-hidden="true"
        />
        <div className="mx-auto my-auto flex flex-col items-center px-6 pt-8 pb-[15vh] text-center">
          <Artwork name="safe" className="mb-5 size-24 compact:size-18" />
          <h1 className="page-title">{t("noVaults.title")}</h1>
          <p className="text-muted-foreground mt-2.5 mb-6 max-w-sm text-sm text-balance leading-relaxed">
            {t("noVaults.description")}
          </p>
          {actions}
        </div>
      </div>
    );
  }

  const recent = (vaults ?? [])
    .flatMap((vault, index) => {
      const query = queries[index];
      if (!query?.data || query.isError) return [];
      return query.data.recent.map((source) => ({ vault, source }));
    })
    .sort((a, b) => b.source.time - a.source.time)
    .slice(0, 4);

  return (
    <div className="app-page min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-6xl gap-6 compact:gap-5">
        <HealthCard
          summary={summary}
          localOnly={
            !!vaults?.length &&
            vaults.every((vault) => getStorageProvider(vault.provider)?.local)
          }
        />
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold">{t("home.title")}</h2>
            {actions}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-4">
            {vaults?.map((vault, index) => (
              <VaultCard
                key={vault.id}
                vault={vault}
                health={queries[index]?.data}
                unavailable={
                  !!queries[index]?.data?.isUnavailable ||
                  !!queries[index]?.isError ||
                  queries[index]?.data === null
                }
              />
            ))}
          </div>
        </section>
        {recent.length > 0 && (
          <section>
            <h2 className="mb-4 text-xl font-semibold">{t("home.recent")}</h2>
            <div className="surface divide-y">
              {recent.map(({ vault, source }) => (
                <RecentBackup
                  key={`${vault.id}:${source.id}`}
                  source={source}
                  vault={vault}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function RecentBackup({
  vault,
  source,
}: {
  vault: ZVaultType;
  source: VaultHealth["recent"][number];
}) {
  const relativeTime = useRelativeTime(source.time);
  return (
    <Link
      to="/$accountId/$vaultId/$sourceId"
      from="/$accountId"
      params={{ vaultId: vault.id, sourceId: source.id }}
      className="ph-no-capture ph-mask group hover:bg-card-hover grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_6rem_8rem_auto] items-center gap-3 px-5 py-2.5 text-[13px] transition-colors first:rounded-t-2xl last:rounded-b-2xl"
    >
      <span className="flex min-w-0 items-center gap-3">
        <SourceCard type={source.type} emoji={source.emoji} size={2.125} />
        <span className="ph-no-capture ph-mask truncate text-sm font-medium">
          {source.name}
        </span>
      </span>
      <span className="ph-no-capture ph-mask text-muted-foreground truncate">
        {vault.name}
      </span>
      <span className="text-muted-foreground text-right tabular-nums">
        {formatSize(source.size)}
      </span>
      <time
        title={new Date(source.time).toLocaleString()}
        dateTime={new Date(source.time).toISOString()}
        className="text-right"
      >
        {relativeTime}
      </time>
      <ChevronRightIcon className="text-muted-foreground size-4 transition-transform motion-safe:group-hover:translate-x-0.5" />
    </Link>
  );
}

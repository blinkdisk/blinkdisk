import {
  resolveStorageProviderType,
  usesNetworkStorage,
} from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@blinkdisk/ui/dropdown-menu";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { cn } from "@blinkdisk/utils/class";
import firstSource from "@desktop/assets/first-source.webp";
import { Artwork } from "@desktop/components/artwork";
import { BackupIcon } from "@desktop/components/backups/icon";
import {
  BackupAllButton,
  BackupPauseNotice,
} from "@desktop/components/backups/pause";
import { Empty } from "@desktop/components/empty";
import { SourceList } from "@desktop/components/sources/list";
import { MaintenanceNotice } from "@desktop/components/vaults/maintenance-notice";
import { ProviderArt } from "@desktop/components/vaults/provider-art";
import { VaultStats } from "@desktop/components/vaults/stat-card";
import { useBackupStartFeedback } from "@desktop/hooks/mutations/core/use-backup-start-feedback";
import {
  type CoreSourceItem,
  useSourceList,
} from "@desktop/hooks/queries/core/use-source-list";
import { useVaultHistory } from "@desktop/hooks/queries/core/use-vault-history";
import type { VaultItem } from "@desktop/hooks/queries/use-vault";
import { useCreateSourceDialog } from "@desktop/hooks/state/use-create-source-dialog";
import { useBackupPause } from "@desktop/hooks/use-backup-pause";
import { useLocalProfile } from "@desktop/hooks/use-local-profile";
import type { SelectedProfile } from "@desktop/hooks/use-profile";
import {
  groupSourcesByProfile,
  hasMultipleProfileUsers,
  matchesProfileListFilters,
  type ProfileListFilters,
  profileFromParts,
  type VaultDevice,
} from "@desktop/lib/profile";
import { buildVaultStats } from "@desktop/lib/vault-stats";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  CheckIcon,
  ChevronDownIcon,
  LockKeyholeIcon,
  MonitorIcon,
  PlusIcon,
  RotateCwIcon,
  UserIcon,
  XIcon,
} from "lucide-react";
import { Fragment, useCallback, useMemo } from "react";

type VaultOverviewProps = {
  vault?: VaultItem;
};

export function VaultOverview({ vault }: VaultOverviewProps) {
  const { t } = useAppTranslation("vault.overview");
  const pause = useBackupPause()?.data;

  const navigate = useNavigate({ from: "/$accountId/$vaultId" });
  const { otherHostName, otherUserName } =
    useSearch({
      from: "/$accountId/$vaultId",
      shouldThrow: false,
    }) ?? {};
  const { openCreateSource } = useCreateSourceDialog();
  const { localHostName, localUserName } = useLocalProfile();

  const localProfile = useMemo(
    () =>
      profileFromParts({
        hostName: localHostName,
        userName: localUserName,
      }),
    [localHostName, localUserName],
  );

  const otherProfileListFilters = useMemo<ProfileListFilters>(
    () => ({
      deviceName: otherHostName || null,
      userName: otherUserName || null,
    }),
    [otherHostName, otherUserName],
  );

  const setOtherProfileListFilters = useCallback(
    (filters: ProfileListFilters) => {
      navigate({
        search: (search) => ({
          ...search,
          otherHostName: filters.deviceName || undefined,
          otherUserName: filters.userName || undefined,
        }),
      });
    },
    [navigate],
  );

  const {
    data: allSources,
    isError,
    isFetching,
    refetch,
  } = useSourceList({ unfiltered: true });
  const grouped = useMemo(
    () => groupSourcesByProfile(allSources, localProfile),
    [allSources, localProfile],
  );
  const currentSources = grouped?.current;
  const hasActiveSources = currentSources?.some(
    (source) => !source.policyPaused,
  );
  const otherProfileSources = grouped?.others;
  const otherProfiles = grouped?.profiles;

  const otherSources = useMemo(
    () =>
      otherProfileSources?.filter((source) =>
        matchesProfileListFilters({
          profile: {
            deviceName: source.source.host,
            userName: source.source.userName,
          },
          filters: otherProfileListFilters,
        }),
      ),
    [otherProfileSources, otherProfileListFilters],
  );

  const isAnyBackupRunning = useMemo(
    () =>
      currentSources?.some(
        (source) =>
          !source.policyPaused &&
          (source.status === "UPLOADING" || source.status === "PENDING"),
      ),
    [currentSources],
  );
  const { startBackup, isStartingBackup, canStartBackup } =
    useBackupStartFeedback({
      profile: localProfile,
      isRunning: isAnyBackupRunning,
      sources: currentSources,
    });

  const stats = useMemo(() => {
    if (!allSources) return null;

    return buildVaultStats(allSources);
  }, [allSources]);

  const statHistory = useVaultHistory(allSources, stats);

  const isOverviewEmpty = allSources?.length === 0;
  const stale = isError && !!allSources?.length;
  const retry = (
    <Button
      size="sm"
      variant="secondary"
      onClick={() => refetch()}
      loading={isFetching}
    >
      <RotateCwIcon />
      {t("sources.retry")}
    </Button>
  );

  return (
    <div className="app-page min-h-0 flex-1 overflow-y-auto">
      <div className="flex min-h-full flex-col gap-[clamp(1.5rem,3vh,2.25rem)] compact:gap-4">
        <header className="flex items-center justify-between gap-5">
          <div className="min-w-0">
            <h1 className="page-title ph-mask truncate" title={vault?.name}>
              {vault?.name ?? <Skeleton width={180} />}
            </h1>
            <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-[13px]">
              {vault ? (
                <>
                  <ProviderArt provider={vault.provider} className="size-4.5" />
                  <span className="truncate">
                    {t(
                      `vault:providers.${resolveStorageProviderType(vault.provider)}.name`,
                    )}
                  </span>
                  <span className="mx-0.5">·</span>
                  <LockKeyholeIcon className="size-3.5 shrink-0" />
                  <span className="shrink-0">{t("encrypted")}</span>
                </>
              ) : (
                <Skeleton width={155} />
              )}
            </p>
          </div>
          {!isOverviewEmpty && !isError && (
            <div className="flex shrink-0 items-center gap-2.5">
              {!currentSources ? (
                <Skeleton width="16rem" height="2.5rem" />
              ) : (
                <>
                  <Button
                    onClick={() => openCreateSource()}
                    variant={hasActiveSources ? "secondary" : "default"}
                    className="h-10 px-4"
                  >
                    <PlusIcon />
                    {t("sources.addSource")}
                  </Button>
                  {hasActiveSources ? (
                    <BackupAllButton
                      onClick={() => startBackup({})}
                      disabled={!localProfile || !canStartBackup}
                      title={
                        currentSources.some((source) => source.policyPaused)
                          ? t("sources.backupScope")
                          : undefined
                      }
                      busy={isStartingBackup}
                      icon={<BackupIcon />}
                    />
                  ) : null}
                </>
              )}
            </div>
          )}
        </header>
        <MaintenanceNotice />
        {(!pause || pause.until || pause.error || hasActiveSources) && (
          <BackupPauseNotice
            network={!!vault && usesNetworkStorage(vault.provider)}
          />
        )}

        {stale && (
          <div
            className="surface flex items-center justify-between gap-4 px-4 py-3 text-sm"
            role="status"
          >
            {t("sources.stale")}
            {retry}
          </div>
        )}
        {isError && !stale ? (
          <Empty
            icon={<Artwork name="lantern" className="size-22" />}
            title={t("sources.unavailable")}
            description={t("sources.connection")}
            containerClassName="flex-1"
          >
            {retry}
          </Empty>
        ) : isOverviewEmpty ? (
          <section className="m-auto flex max-w-sm flex-col items-center pt-2 pb-16 text-center compact:pb-6">
            <img
              src={firstSource}
              alt=""
              draggable={false}
              width={720}
              height={480}
              className="mb-6 h-[clamp(7rem,18vh,12rem)] w-auto translate-x-[4%] compact:mb-4 compact:h-24"
            />
            <h2 className="page-title">{t("sources.empty.title")}</h2>
            <p className="text-muted-foreground mt-2.5 mb-6 text-sm text-balance leading-relaxed">
              {t("sources.empty.description")}
            </p>
            <Button className="h-10 px-4" onClick={() => openCreateSource()}>
              <PlusIcon />
              {t("sources.addSource")}
            </Button>
          </section>
        ) : (
          <>
            <VaultStats key={vault?.id} stats={stats} history={statHistory} />
            <SourceSection
              title={t("currentProfile.title")}
              sources={currentSources}
              profile={localProfile}
              allowBackupActions={!stale}
              actions={
                localProfile && (
                  <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-[13px]">
                    <MonitorIcon className="size-3.5 shrink-0" />
                    <span className="ph-mask truncate">
                      {localProfile.deviceName}
                    </span>
                    <span className="mx-0.5">·</span>
                    <span className="ph-mask truncate">
                      {localProfile.userName}
                    </span>
                  </span>
                )
              }
              empty={{
                title: t("sources.empty.title"),
                description: t("sources.empty.description"),
              }}
            />
            {otherProfiles?.length ? (
              <SourceSection
                title={t("otherProfiles.title")}
                sources={otherSources}
                profile={null}
                allowBackupActions={false}
                actions={
                  <ProfileSelects
                    profiles={otherProfiles}
                    value={otherProfileListFilters}
                    onChange={setOtherProfileListFilters}
                  />
                }
                empty={{
                  title: t("otherProfiles.empty.title"),
                  description: t("otherProfiles.empty.description"),
                }}
              />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

type SourceSectionProps = {
  title: string;
  sources: CoreSourceItem[] | null | undefined;
  profile: SelectedProfile;
  allowBackupActions?: boolean;
  actions?: React.ReactNode;
  empty: { title: string; description: string };
};

function SourceSection({
  title,
  sources,
  profile,
  allowBackupActions,
  actions,
  empty,
}: SourceSectionProps) {
  return (
    <section>
      <div className="mb-3.5 flex items-center justify-between gap-4 compact:mb-2">
        <h2 className="flex shrink-0 items-center gap-2 text-lg font-semibold">
          {title}
          {sources?.length ? (
            <span className="text-muted-foreground bg-muted grid h-5 min-w-5 place-items-center rounded-md px-1 text-xs font-medium tabular-nums">
              {sources.length}
            </span>
          ) : null}
        </h2>
        {actions}
      </div>
      {sources?.length === 0 ? (
        <Empty
          icon={
            <Artwork
              name={profile ? "archive" : "search"}
              className="size-16"
            />
          }
          title={empty.title}
          description={empty.description}
        />
      ) : (
        <SourceList
          sources={sources}
          profile={profile}
          allowBackupActions={allowBackupActions}
        />
      )}
    </section>
  );
}

type ProfileSelectsProps = {
  profiles: VaultDevice[];
  value: ProfileListFilters;
  onChange: (filters: ProfileListFilters) => void;
};

function ProfileSelects({ profiles, value, onChange }: ProfileSelectsProps) {
  const { t } = useAppTranslation("vault.overview.otherProfiles.select");

  const isFiltered = !!value.deviceName || !!value.userName;
  const selectedLabel =
    value.deviceName && value.userName
      ? `${value.deviceName} / ${value.userName}`
      : value.deviceName || value.userName || t("all");
  const TriggerIcon = value.userName ? UserIcon : MonitorIcon;

  return (
    <DropdownMenu>
      <div className="relative">
        <DropdownMenuTrigger className="border-input bg-card hover:bg-card-hover flex h-9 w-56 select-none items-center justify-between gap-1.5 whitespace-nowrap rounded-lg border py-2 pl-3 pr-3 text-sm transition-colors focus:z-10">
          <div
            className={cn(
              "flex min-w-0 items-center gap-2.5",
              isFiltered && "pr-6",
            )}
          >
            <TriggerIcon className="size-4.25 shrink-0" />
            <span className={cn("truncate", isFiltered && "ph-mask")}>
              {selectedLabel}
            </span>
          </div>
          {!isFiltered ? (
            <ChevronDownIcon className="text-muted-foreground pointer-events-none size-4 shrink-0" />
          ) : null}
        </DropdownMenuTrigger>
        {isFiltered ? (
          <button
            type="button"
            aria-label={t("clear")}
            title={t("clear")}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();

              onChange({
                deviceName: null,
                userName: null,
              });
            }}
            className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring absolute right-2 top-1/2 z-10 flex size-5 -translate-y-1/2 items-center justify-center rounded-sm outline-none transition-colors focus-visible:ring-2"
          >
            <XIcon className="size-3.5" />
          </button>
        ) : null}
      </div>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => {
              onChange({
                deviceName: null,
                userName: null,
              });
            }}
            className="justify-between"
            aria-current={!isFiltered}
          >
            <span className="flex min-w-0 items-center gap-2">
              <MonitorIcon className="size-4 shrink-0" />
              <span className="truncate">{t("all")}</span>
            </span>
            {!isFiltered ? (
              <CheckIcon className="text-primary ml-auto size-4" />
            ) : null}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {profiles.map((device, index) => {
            const showUsers = hasMultipleProfileUsers(device);
            const isDeviceSelected =
              value.deviceName === device.hostName &&
              (!value.userName || !showUsers);

            return (
              <Fragment key={device.hostName}>
                {index > 0 ? <DropdownMenuSeparator /> : null}
                <DropdownMenuItem
                  onClick={() => {
                    onChange({
                      deviceName: device.hostName,
                      userName: null,
                    });
                  }}
                  aria-current={isDeviceSelected}
                  className="justify-between font-medium"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <MonitorIcon className="size-4 shrink-0" />
                    <span className="ph-mask truncate">{device.hostName}</span>
                  </span>
                  {isDeviceSelected ? (
                    <CheckIcon className="text-primary ml-auto size-4" />
                  ) : null}
                </DropdownMenuItem>
                {showUsers
                  ? device.users.map(({ userName }) => {
                      const isUserSelected =
                        value.deviceName === device.hostName &&
                        value.userName === userName;

                      return (
                        <DropdownMenuItem
                          key={`${device.hostName}:${userName}`}
                          onClick={() => {
                            onChange({
                              deviceName: device.hostName,
                              userName,
                            });
                          }}
                          aria-current={isUserSelected}
                          className="justify-between pl-8"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <UserIcon className="text-muted-foreground size-4 shrink-0" />
                            <span className="ph-mask truncate">{userName}</span>
                          </span>
                          {isUserSelected ? (
                            <CheckIcon className="text-primary ml-auto size-4" />
                          ) : null}
                        </DropdownMenuItem>
                      );
                    })
                  : null}
              </Fragment>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

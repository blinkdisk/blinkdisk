import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { CircularProgress } from "@blinkdisk/ui/circular-progress";
import { Loader } from "@blinkdisk/ui/loader";
import { Progress } from "@blinkdisk/ui/progress";
import { cn } from "@blinkdisk/utils/class";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { Artwork } from "@desktop/components/artwork";
import { useOnboardingProgress } from "@desktop/components/onboarding/progress";
import {
  OnboardingHeading,
  OnboardingSection,
} from "@desktop/components/onboarding/step";
import { SourceCard } from "@desktop/components/sources/card";
import { useStartBackup } from "@desktop/hooks/mutations/core/use-start-backup";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import {
  type FirstBackupStage,
  useOnboarding,
} from "@desktop/hooks/state/use-onboarding";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useFirstBackup } from "@desktop/hooks/use-first-backup";
import { useOnboardingExit } from "@desktop/hooks/use-onboarding-exit";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { formatInt, formatSize } from "@desktop/lib/number";
import {
  type BackupView,
  getRetryFolders,
  type summarizeBackup,
} from "@desktop/lib/onboarding";
import { getPathName } from "@desktop/lib/source";
import {
  ArrowRightIcon,
  BellIcon,
  CheckIcon,
  PauseIcon,
  RotateCwIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

type Backup = ReturnType<typeof summarizeBackup>;
type ProgressState = ReturnType<typeof useOnboardingProgress>;
type Exit = () => Promise<boolean>;

export function OnboardingBackup() {
  const progress = useOnboardingProgress();
  const { view, backup, failedPaths } = progress;
  const { exitOnboarding } = useOnboardingExit();

  const exit = () => exitOnboarding({ outcome: "completed", backup: view });

  return (
    <div key={view}>
      <BackupArtwork view={view} />
      {view === "STARTING" ? (
        <Starting exit={exit} />
      ) : view === "RUNNING" ? (
        <Running backup={backup} failedPaths={failedPaths} exit={exit} />
      ) : view === "DONE" ? (
        <Complete backup={backup} exit={exit} />
      ) : (
        <BackupProblem progress={progress} exit={exit} />
      )}
    </div>
  );
}

function BackupArtwork({ view }: { view: BackupView }) {
  const success = view === "DONE";
  const active = view === "STARTING" || view === "RUNNING";
  const Icon = view === "PAUSED" ? PauseIcon : TriangleAlertIcon;

  return (
    <div
      aria-hidden="true"
      className="compact:mb-3 compact:size-14 relative mb-5 size-22"
    >
      <Artwork
        name={success ? "shield" : active ? "balloon" : "lantern"}
        className={cn(
          "animate-in zoom-in-75 fade-in size-full duration-500",
          active && "balloon-flight",
        )}
      />
      {!active && !success && (
        <span className="border-background animate-in zoom-in-50 fade-in fill-mode-both compact:size-6 absolute -right-1 bottom-0 flex size-8 items-center justify-center rounded-full border-[3px] bg-amber-600 text-white shadow-sm delay-200 duration-300">
          <Icon className="compact:size-3 size-4" strokeWidth={3} />
        </span>
      )}
    </div>
  );
}

const stages: FirstBackupStage[] = ["VAULT", "FOLDERS", "UPLOAD"];

function Starting({ exit }: { exit: Exit }) {
  const { t } = useAppTranslation("onboarding.backup");
  const { firstBackup } = useOnboarding();
  const [delayed, setDelayed] = useState(false);
  const reconnecting = firstBackup.status === "IDLE";
  const current = stages.indexOf(firstBackup.stage);

  useEffect(() => {
    const timeout = setTimeout(() => setDelayed(true), 15_000);
    return () => clearTimeout(timeout);
  }, []);

  return (
    <>
      <OnboardingHeading
        title={t(reconnecting ? "starting.checking" : "starting.title")}
        description={t("starting.description")}
      />
      <OnboardingSection className="compact:mt-3.5 mt-6">
        {reconnecting ? (
          <Loader small />
        ) : (
          <ol className="surface compact:gap-2 compact:p-3 grid gap-4 p-5">
            {stages.map((stage, index) => (
              <li
                key={stage}
                aria-current={index === current ? "step" : undefined}
                className={cn(
                  "flex items-center gap-3 text-sm transition-colors",
                  index > current && "text-muted-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex size-6 items-center justify-center"
                >
                  {index < current ? (
                    <span className="bg-success/10 text-success animate-in zoom-in-50 flex size-6 items-center justify-center rounded-full">
                      <CheckIcon className="size-3" strokeWidth={3} />
                    </span>
                  ) : index === current ? (
                    <Loader small />
                  ) : (
                    <span className="size-2 rounded-full bg-current opacity-30" />
                  )}
                </span>
                {t(`starting.steps.${stage}`)}
              </li>
            ))}
          </ol>
        )}
        <p
          role="status"
          className={delayed ? "text-muted-foreground mt-4 text-sm" : "sr-only"}
        >
          {delayed
            ? t("starting.delay")
            : reconnecting
              ? t("starting.checking")
              : t(`starting.steps.${firstBackup.stage}`)}
        </p>
        {delayed && firstBackup.status !== "PENDING" && (
          <Button size="lg" className="mt-4 w-full" onClick={exit}>
            {t("open")} <ArrowRightIcon />
          </Button>
        )}
      </OnboardingSection>
    </>
  );
}

function BackupProblem({
  progress,
  exit,
}: {
  progress: ProgressState;
  exit: Exit;
}) {
  const { t } = useAppTranslation("onboarding.backup");
  const { vaultId } = useVaultId();
  const { firstBackup } = useOnboarding();
  const { selected } = progress.folderSelection;
  const {
    view,
    backup,
    profile,
    failedPaths,
    statusUnavailable,
    refresh,
    restored,
    vaultFailed,
  } = progress;
  const [refreshing, setRefreshing] = useState(false);
  const { startFirstBackup } = useFirstBackup();
  const startFailed = firstBackup.status === "ERROR";
  const checkStatus =
    statusUnavailable && !startFailed && firstBackup.status !== "PENDING";
  const { mutate: resumeBackup, isPending: isResuming } = useStartBackup({
    profile,
  });
  const problemFolders = backup.items.filter((item) => item.needsAttention);
  const missing = failedPaths.length > 0;
  const retryFolders = getRetryFolders({
    selected,
    failedPaths,
    items: backup.items,
    restored,
    startFailed,
  });
  const canRetry =
    checkStatus ||
    (!!vaultId && retryFolders.length > 0 && (view !== "ERROR" || startFailed));

  async function retry() {
    if (checkStatus) {
      setRefreshing(true);
      try {
        await refresh();
      } catch (error) {
        showErrorToast(error);
      } finally {
        setRefreshing(false);
      }
      return;
    }

    if (!vaultId || !retryFolders.length) return;
    if (!missing && !startFailed && profile && retryFolders.length === 1)
      return resumeBackup({ path: retryFolders[0]?.path });
    await startFirstBackup(vaultId, retryFolders, true);
  }

  function description() {
    if (vaultFailed) return t("error.steps.VAULT");
    if (checkStatus) return t("error.status");
    if (view === "PAUSED") return t("paused.description");
    if (startFailed) return t(`error.steps.${firstBackup.stage}`);
    if (view === "ERROR") return t("error.description");
    if (
      missing ||
      problemFolders.some(
        ({ state }) => state === "MISSING" || state === "PERMISSION",
      )
    )
      return t("issue.access");
    if (problemFolders.some(({ state }) => state === "SKIPPED"))
      return t("issue.skipped");
    return t("issue.description");
  }

  return (
    <>
      <OnboardingHeading
        title={t(
          checkStatus && !vaultFailed
            ? "error.check"
            : view === "PAUSED"
              ? "paused.title"
              : view === "ISSUE"
                ? "issue.title"
                : "error.title",
        )}
        description={description()}
      />
      {!checkStatus &&
        (view === "ISSUE" ||
          view === "PAUSED" ||
          (missing && firstBackup.stage !== "VAULT")) && (
          <OnboardingSection className="compact:mt-3.5 mt-6">
            <FolderList
              backup={backup}
              failedPaths={failedPaths}
              className="surface compact:py-3 px-5 py-4"
            />
          </OnboardingSection>
        )}
      <OnboardingSection
        order={2}
        className="compact:mt-3.5 mt-6 flex items-center gap-3"
      >
        {canRetry && (
          <Button
            size="lg"
            className="flex-1"
            loading={checkStatus ? refreshing : isResuming}
            onClick={retry}
          >
            <RotateCwIcon />
            {t(view === "PAUSED" ? "paused.resume" : "error.retry")}
          </Button>
        )}
        <Button
          size="lg"
          className="flex-1"
          variant={canRetry ? "secondary" : "default"}
          disabled={firstBackup.status === "PENDING"}
          onClick={exit}
        >
          {t("open")}
        </Button>
      </OnboardingSection>
    </>
  );
}

function Running({
  backup,
  failedPaths,
  exit,
}: {
  backup: Backup;
  failedPaths: string[];
  exit: Exit;
}) {
  const { t } = useAppTranslation("onboarding.backup");

  return (
    <>
      <OnboardingHeading
        title={t("running.title")}
        description={t("running.description")}
      />
      <OnboardingSection className="compact:mt-3.5 mt-6">
        <div className="surface compact:p-3.5 p-5">
          <div className="flex items-end justify-between gap-4">
            <p className="compact:text-2xl text-4xl font-semibold tabular-nums leading-none tracking-[-0.045em]">
              {backup.progress.toLocaleString(undefined, { style: "percent" })}
            </p>
            <p className="text-muted-foreground text-sm tabular-nums">
              {t("stats.progress", {
                files: t("stats.files", {
                  count: backup.protectedFiles,
                  formatted: formatInt(backup.protectedFiles),
                }),
                size: formatSize(backup.protectedBytes, { round: 1 }),
              })}
            </p>
          </div>
          <Progress
            aria-label={t("running.title")}
            value={backup.progress * 100}
            className="compact:mt-2 mt-4 **:data-[slot=progress-track]:h-2 **:data-[slot=progress-indicator]:duration-700"
          />
          <FolderList
            backup={backup}
            failedPaths={failedPaths}
            className="compact:mt-2 compact:pt-2 mt-5 border-t pt-4"
          />
        </div>
      </OnboardingSection>
      <OnboardingSection order={2} className="compact:mt-3.5 mt-6">
        <p className="text-muted-foreground text-sm">
          {t("running.background")}
        </p>
        <Button size="lg" className="compact:mt-3 mt-5 w-full" onClick={exit}>
          {t("continue")}
          <ArrowRightIcon />
        </Button>
      </OnboardingSection>
    </>
  );
}

function Complete({ backup, exit }: { backup: Backup; exit: Exit }) {
  const { t } = useAppTranslation("onboarding.backup");
  const { isLocalAccount } = useAccountId();
  const { openAuthDialog } = useAuthDialog();
  return (
    <>
      <OnboardingHeading
        title={t(backup.protectedFiles ? "done.title" : "done.emptyTitle")}
        description={t(
          !backup.protectedFiles
            ? "done.empty"
            : backup.hasExclusions
              ? "done.excluded"
              : "done.description",
        )}
      />
      <OnboardingSection className="compact:mt-3.5 mt-6">
        <dl className="surface grid grid-cols-2 divide-x">
          <Stat
            value={formatInt(backup.protectedFiles)}
            label={t("done.files", { count: backup.protectedFiles })}
          />
          <Stat
            value={formatSize(backup.protectedBytes, { round: 1 })}
            label={t("done.size")}
          />
        </dl>
      </OnboardingSection>
      <OnboardingSection order={2} className="compact:mt-3.5 mt-6">
        <Button size="lg" className="w-full" onClick={exit}>
          {t("open")}
          <ArrowRightIcon />
        </Button>
        {isLocalAccount ? (
          <div className="compact:mt-3 compact:pt-3 mt-8 flex items-center gap-4 border-t pt-6">
            <BellIcon className="text-muted-foreground size-4 shrink-0" />
            <p className="text-muted-foreground flex-1 text-sm">
              {t("account.description")}
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                if (await exit()) void openAuthDialog();
              }}
            >
              {t("account.button")}
            </Button>
          </div>
        ) : null}
      </OnboardingSection>
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="compact:py-3 flex flex-col-reverse px-5 py-4">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="compact:text-xl text-[1.625rem] font-semibold tabular-nums tracking-[-0.04em]">
        {value}
      </dd>
    </div>
  );
}

function FolderList({
  backup,
  failedPaths,
  className,
}: {
  backup: Backup;
  failedPaths: string[];
  className?: string;
}) {
  const { t } = useAppTranslation("onboarding.backup.folder");
  return (
    <ul
      className={cn(
        "ph-no-capture ph-mask compact:max-h-26 compact:gap-2 grid max-h-44 gap-3 overflow-y-auto",
        className,
      )}
    >
      {failedPaths.map((path) => (
        <li key={path} className="flex items-center gap-3">
          <SourceCard size={1.75} />
          <p
            title={path}
            className="ph-no-capture ph-mask min-w-0 flex-1 truncate text-sm font-medium"
          >
            {getPathName(path)}
          </p>
          <span className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400">
            {t("NOT_ADDED")}
            <TriangleAlertIcon className="size-3.5" />
          </span>
        </li>
      ))}
      {backup.items.map(({ source, state, progress, needsAttention }) => (
        <li key={source.id} className="flex items-center gap-3">
          <SourceCard emoji={source.emoji} size={1.75} />
          <p
            title={source.source.path}
            className="ph-no-capture ph-mask min-w-0 flex-1 truncate text-sm font-medium"
          >
            {source.name || getPathName(source.source.path)}
          </p>
          <span
            className={cn(
              "flex items-center gap-2 text-xs font-medium tabular-nums",
              state === "WAITING" && "text-muted-foreground",
              state === "DONE" && "text-success",
              needsAttention && "text-amber-700 dark:text-amber-400",
            )}
          >
            {state === "RUNNING"
              ? progress.toLocaleString(undefined, { style: "percent" })
              : t(state)}
            {state === "RUNNING" ? (
              <CircularProgress
                value={progress * 100}
                size={14}
                strokeWidth={3}
                className="text-primary"
                progressClassName="text-primary"
              />
            ) : state === "DONE" ? (
              <CheckIcon className="size-3.5" strokeWidth={3} />
            ) : needsAttention ? (
              <TriangleAlertIcon className="size-3.5" />
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { cn } from "@blinkdisk/utils/class";
import { Artwork } from "@desktop/components/artwork";
import { CloudBlinkStorageNote } from "@desktop/components/dialogs/create-vault/storage-note";
import { useOnboardingProgress } from "@desktop/components/onboarding/progress";
import { useOnboarding } from "@desktop/hooks/state/use-onboarding";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { formatSize } from "@desktop/lib/number";
import type { BackupView, OnboardingStep } from "@desktop/lib/onboarding";
import { getPathName } from "@desktop/lib/source";
import {
  CalendarClockIcon,
  CheckIcon,
  HistoryIcon,
  PauseIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

export function OnboardingPlan({ step }: { step: OnboardingStep }) {
  const { t } = useAppTranslation("onboarding.plan");
  const { t: tProvider } = useAppTranslation("vault.providers");

  const { storage, provider } = useOnboarding();
  const { vaultId } = useVaultId();
  const {
    view: backupView,
    sources,
    failedPaths,
    folderSelection,
    restored,
    activeVault: vault,
  } = useOnboardingProgress();
  const { folders, selected, sizes } = folderSelection;

  const resuming = !!vaultId && restored;
  const files = resuming
    ? (sources ?? [])
        .map((source) => ({
          path: source.source.path,
          name: source.name || getPathName(source.source.path),
        }))
        .concat(failedPaths.map((path) => ({ path, name: getPathName(path) })))
    : selected;
  const filesLoaded = !!(resuming ? sources : folders);
  const filesProblem =
    !!vaultId &&
    (backupView === "ISSUE" || backupView === "ERROR" || !!failedPaths.length);
  const bytes = files.every((file) => typeof sizes[file.path] === "number")
    ? files.reduce((total, file) => total + (sizes[file.path] || 0), 0)
    : null;
  const filesCount = t("files.value", { count: files.length });
  const providerType = vaultId
    ? vault?.provider
    : step === "folders"
      ? undefined
      : storage === "CLOUDBLINK"
        ? "CLOUDBLINK"
        : provider;
  const isCloudBlink = providerType === "CLOUDBLINK";
  const storageChosen = step === "password" || step === "backup";
  const locked = !!vaultId && !!vault;
  const storageTitle = providerType
    ? tProvider(`${resolveStorageProviderType(providerType)}.name`)
    : t(step === "storage" ? "storage.custom" : "storage.label");
  const storageDetail = providerType
    ? t("storage.custom")
    : t(step === "storage" ? "storage.choose" : "storage.pending");

  return (
    <div className="bg-muted animate-in fade-in relative flex h-full flex-col overflow-y-auto rounded-3xl duration-500">
      <div
        aria-hidden="true"
        className="relative min-h-28 flex-1 overflow-hidden"
      >
        <div className="scene-archive absolute inset-0" />
        {/* Keep the landing page artwork’s baked-in fade below the crop. */}
        <div
          className={cn(
            "scene-home absolute inset-x-0 top-0 -bottom-[22%] bg-position-[86%_center] transition-opacity duration-500",
            !isCloudBlink && "opacity-0",
          )}
        />
      </div>
      <div className="px-[clamp(1.5rem,3vw,2.5rem)] py-[clamp(1.25rem,3.8vh,2.25rem)]">
        <div className="mb-[clamp(1rem,2.75vh,1.625rem)] flex items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">{t("title")}</h2>
          {vaultId ? <PlanStatus view={backupView} /> : null}
        </div>
        <ol
          aria-live="polite"
          className="grid gap-[clamp(0.625rem,2vh,1.25rem)]"
        >
          <PlanRow
            icon="folder"
            complete={step !== "folders" && files.length > 0 && !filesProblem}
            warning={filesProblem}
            title={
              !files.length
                ? t("files.label")
                : !bytes
                  ? filesCount
                  : t("files.valueSize", {
                      value: filesCount,
                      size: formatSize(bytes, { round: 1 }),
                    })
            }
            detail={
              files.length
                ? files.map((file) => file.name).join(", ")
                : t(filesLoaded ? "files.empty" : "files.pending")
            }
            privateDetail={files.length > 0}
          />
          <PlanRow
            icon={isCloudBlink ? "cloud" : "drive"}
            complete={storageChosen && !!providerType}
            title={storageTitle}
            detail={isCloudBlink ? <CloudBlinkStorageNote /> : storageDetail}
          />
          <PlanRow
            icon="lock"
            complete={locked}
            title={t("encryption.label")}
            detail={t(locked ? "encryption.detail" : "encryption.pending")}
          />
        </ol>
        <ul className="text-muted-foreground mt-[clamp(1rem,3vh,1.75rem)] flex flex-wrap gap-x-6 gap-y-2 border-t pt-[clamp(1rem,2.5vh,1.5rem)] text-[0.8125rem] font-medium">
          <li className="flex items-center gap-2">
            <CalendarClockIcon className="size-4" />
            {t("presets.schedule")}
          </li>
          <li className="flex items-center gap-2">
            <HistoryIcon className="size-4" />
            {t("presets.history")}
          </li>
        </ul>
      </div>
    </div>
  );
}

type PlanRowProps = {
  icon: ComponentProps<typeof Artwork>["name"];
  complete: boolean;
  warning?: boolean;
  title: string;
  detail: ReactNode;
  privateDetail?: boolean;
};

function PlanRow({
  icon,
  complete,
  warning,
  title,
  detail,
  privateDetail,
}: PlanRowProps) {
  return (
    <li className="flex min-w-0 items-center gap-4">
      <Artwork
        key={icon}
        name={icon}
        className="animate-in zoom-in-90 fade-in size-[clamp(3rem,7.5vh,4rem)] duration-300"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold tracking-tight">{title}</p>
        <p
          className={cn(
            "text-muted-foreground mt-0.5 truncate text-sm",
            privateDetail && "ph-mask",
          )}
          title={typeof detail === "string" ? detail : undefined}
        >
          {detail}
        </p>
      </div>
      {warning && (
        <TriangleAlertIcon className="size-4.5 shrink-0 text-amber-700 dark:text-amber-400" />
      )}
      {complete && (
        <span className="bg-success/10 text-success animate-in zoom-in-50 fade-in grid size-6 shrink-0 place-items-center rounded-full duration-300">
          <CheckIcon className="size-3.5" strokeWidth={3} />
        </span>
      )}
    </li>
  );
}

const viewStatuses = {
  STARTING: "starting",
  RUNNING: "running",
  DONE: "protected",
  ISSUE: "attention",
  ERROR: "attention",
  PAUSED: "paused",
} as const satisfies Record<BackupView, string>;

const statusStyles = {
  starting: "bg-accent text-accent-foreground",
  running: "bg-accent text-accent-foreground",
  protected: "bg-success/10 text-success",
  attention: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  paused: "bg-foreground/5 text-muted-foreground",
};

function PlanStatus({ view }: { view: BackupView }) {
  const { t } = useAppTranslation("onboarding.plan.status");
  const status = viewStatuses[view];

  return (
    <span
      key={status}
      className={cn(
        "animate-in fade-in zoom-in-90 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        statusStyles[status],
      )}
    >
      {status === "protected" ? (
        <ShieldCheckIcon className="size-3.5" />
      ) : status === "attention" ? (
        <TriangleAlertIcon className="size-3.5" />
      ) : status === "paused" ? (
        <PauseIcon className="size-3.5" />
      ) : (
        <span className="relative mx-0.5 flex size-1.5">
          <span className="bg-primary absolute inline-flex size-full animate-ping rounded-full opacity-75 motion-reduce:animate-none" />
          <span className="bg-primary relative inline-flex size-1.5 rounded-full" />
        </span>
      )}
      {t(status)}
    </span>
  );
}

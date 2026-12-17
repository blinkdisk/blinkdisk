import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Checkbox } from "@blinkdisk/ui/checkbox";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { cn } from "@blinkdisk/utils/class";
import { useOnboardingProgress } from "@desktop/components/onboarding/progress";
import {
  OnboardingHeading,
  OnboardingSection,
} from "@desktop/components/onboarding/step";
import { SourceCard } from "@desktop/components/sources/card";
import { useOnboarding } from "@desktop/hooks/state/use-onboarding";
import { formatSize } from "@desktop/lib/number";
import { folderPathKey, type OnboardingFolder } from "@desktop/lib/onboarding";
import {
  ArrowRightIcon,
  FolderPlusIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useId, useState } from "react";

export function OnboardingFolders() {
  const { t } = useAppTranslation("onboarding.folders");
  const { setView, selectFolder, addFolder } = useOnboarding();
  const {
    folders,
    sizes,
    summary,
    isMeasuring,
    checkSizes,
    suggestionsFailed,
    retrySuggestions,
    retrySizes,
  } = useOnboardingProgress().folderSelection;
  const [dialogFailed, setDialogFailed] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [duplicate, setDuplicate] = useState(false);

  async function chooseFolder() {
    if (choosing) return;
    setChoosing(true);
    setDuplicate(false);
    setDialogFailed(false);
    try {
      const result = await window.electron.dialog.open({
        title: t("dialogTitle"),
        properties: ["openDirectory"],
      });

      const path = result.filePaths[0];
      if (result.canceled || !path) return;
      const existing = folders?.find(
        (folder) => folderPathKey(folder.path) === folderPathKey(path),
      );
      if (existing?.selected) setDuplicate(true);
      else if (existing) selectFolder(existing.path, true);
      else addFolder(path);
    } catch {
      setDialogFailed(true);
    } finally {
      setChoosing(false);
    }
  }

  const unavailable = isMeasuring && summary.hasUnavailable;

  return (
    <>
      <OnboardingHeading
        title={t("title")}
        description={t(
          suggestionsFailed || folders?.length === 0 ? "empty" : "description",
        )}
      />
      <OnboardingSection className="ph-no-capture ph-mask compact:mt-3.5 compact:gap-2.5 mt-6 grid grid-cols-2 gap-3">
        {folders
          ? folders.map((folder) => (
              <FolderTile
                key={folder.path}
                folder={folder}
                size={sizes[folder.path]}
                isMeasuring={isMeasuring}
                onToggle={() => {
                  setDuplicate(false);
                  selectFolder(folder.path, !folder.selected);
                }}
              />
            ))
          : [1, 2, 3, 4, 5, 6].map((key) => (
              <Skeleton key={key} height="4.5rem" className="rounded-xl" />
            ))}
        <Button
          type="button"
          variant="secondary"
          disabled={choosing || !folders}
          onClick={chooseFolder}
          className="ph-no-capture ph-mask compact:h-10 col-span-full h-12 rounded-xl"
        >
          <FolderPlusIcon className="size-4" />
          {t("add")}
        </Button>
        {checkSizes && (
          <div className="text-muted-foreground col-span-full flex items-center justify-between gap-3 text-xs">
            <p>{t("permission")}</p>
            <Button
              size="sm"
              variant="link"
              className="px-0"
              onClick={checkSizes}
            >
              {t("checkSizes")}
            </Button>
          </div>
        )}
        {duplicate && (
          <p
            role="status"
            className="text-muted-foreground col-span-full text-center text-sm"
          >
            {t("duplicate")}
          </p>
        )}
        {(suggestionsFailed || dialogFailed || unavailable) && (
          <div className="col-span-full flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
            <TriangleAlertIcon className="size-4 shrink-0" />
            <p role="status" className="flex-1">
              {t(
                dialogFailed
                  ? "dialogFailed"
                  : suggestionsFailed
                    ? "suggestionsFailed"
                    : "sizeFailed",
              )}
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                if (dialogFailed) void chooseFolder();
                else if (suggestionsFailed) void retrySuggestions();
                else retrySizes();
              }}
            >
              {t("retry")}
            </Button>
          </div>
        )}
      </OnboardingSection>
      <OnboardingSection order={2} className="compact:mt-3.5 mt-6">
        <Button
          className="w-full"
          size="lg"
          disabled={!summary.count}
          onClick={() => setView("storage")}
        >
          {summary.count || !folders ? t("continue") : t("none")}
          <ArrowRightIcon />
        </Button>
      </OnboardingSection>
    </>
  );
}

type FolderTileProps = {
  folder: OnboardingFolder;
  size: number | null | undefined;
  isMeasuring: boolean;
  onToggle: () => void;
};

function FolderTile({ folder, size, isMeasuring, onToggle }: FolderTileProps) {
  const { t } = useAppTranslation("onboarding.folders");
  const id = useId();

  return (
    <label
      htmlFor={id}
      title={folder.path}
      className={cn(
        "group ph-no-capture ph-mask compact:h-15 has-focus-visible:ring-ring/50 flex h-[clamp(4rem,9vh,4.75rem)] min-w-0 items-center gap-2.5 rounded-xl border px-2.5 text-left transition-colors has-focus-visible:ring-3",
        folder.selected
          ? "bg-primary/5 border-primary/55"
          : "bg-card hover:bg-card-hover hover:border-foreground/25",
      )}
    >
      <SourceCard
        emoji={folder.emoji}
        size={2.5}
        className={cn(
          "transition-[opacity,translate] motion-safe:group-hover:-translate-y-0.5",
          !folder.selected && "opacity-70",
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="ph-no-capture ph-mask block truncate text-sm font-semibold">
          {folder.name}
        </span>
        <span className="text-muted-foreground ph-no-capture ph-mask mt-0.5 block truncate text-xs tabular-nums">
          {size === undefined
            ? t(isMeasuring ? "calculating" : "notMeasured")
            : size === null
              ? t("unavailable")
              : formatSize(size, { round: 1 })}
        </span>
      </span>
      <Checkbox
        id={id}
        checked={folder.selected}
        onCheckedChange={onToggle}
        className="ph-no-capture ph-mask size-4.5 rounded-[5px]"
      />
    </label>
  );
}

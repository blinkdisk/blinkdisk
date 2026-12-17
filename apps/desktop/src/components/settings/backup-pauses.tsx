import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { Switch } from "@blinkdisk/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@blinkdisk/ui/tooltip";
import {
  manualPauseTitle,
  PauseMenu,
  ResumeBackups,
} from "@desktop/components/backups/pause";
import {
  SettingsGroup,
  SettingsPanel,
  SettingsRow,
} from "@desktop/components/settings";
import {
  scheduledHolds,
  useBackupPause,
} from "@desktop/hooks/use-backup-pause";
import { CirclePauseIcon, InfoIcon } from "lucide-react";

function PauseSettingTitle({ name }: { name: "battery" | "metered" }) {
  const { t } = useAppTranslation("settings.backupPause");
  return (
    <span className="inline-flex items-center gap-1">
      {t(`${name}.label`)}
      <Tooltip>
        <TooltipTrigger
          type="button"
          aria-label={t(`${name}.helpLabel`)}
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -my-1 grid size-6 shrink-0 place-items-center rounded-md transition-colors focus-visible:ring-2"
        >
          <InfoIcon aria-hidden="true" className="size-3.5" />
        </TooltipTrigger>
        <TooltipContent className="max-w-64 leading-5">
          {t(`${name}.help`)}
        </TooltipContent>
      </Tooltip>
    </span>
  );
}

export function BackupPauses() {
  const { t } = useAppTranslation("settings.backupPause");
  const pause = useBackupPause();
  if (!pause) return null;
  const { data, loading, pending, retry, set } = pause;
  const { battery, metered } = scheduledHolds(data, true);
  const batteryUnknown = data?.pauseOnBattery && data.onBattery === null;
  const meteredUnknown = data?.pauseOnMetered && data.metered === null;

  return (
    <SettingsGroup title={t("title")}>
      {loading ? (
        <Skeleton height={236} borderRadius={16} />
      ) : !data ? (
        <SettingsPanel>
          <SettingsRow title={t("readError")}>
            <Button size="sm" variant="secondary" onClick={() => retry()}>
              {t("retry")}
            </Button>
          </SettingsRow>
        </SettingsPanel>
      ) : (
        <>
          <SettingsPanel>
            <SettingsRow
              title={manualPauseTitle(t, data.until, data.error)}
              description={t(
                !data.until || data.error
                  ? "scope"
                  : battery || metered
                    ? "overlap"
                    : "paused",
              )}
            >
              {data.until ? (
                <ResumeBackups />
              ) : (
                <PauseMenu
                  trigger={
                    <Button size="sm" variant="secondary" disabled={!!pending}>
                      <CirclePauseIcon />
                      {t("pause")}
                    </Button>
                  }
                />
              )}
            </SettingsRow>
            <SettingsRow
              title={<PauseSettingTitle name="battery" />}
              description={t(
                batteryUnknown ? "battery.unknown" : "battery.description",
              )}
            >
              <Switch
                checked={pending?.pauseOnBattery ?? data.pauseOnBattery}
                disabled={!!pending}
                aria-label={t("battery.label")}
                onCheckedChange={(pauseOnBattery) => set({ pauseOnBattery })}
              />
            </SettingsRow>
            <SettingsRow
              title={<PauseSettingTitle name="metered" />}
              description={t(
                meteredUnknown ? "metered.unknown" : "metered.description",
              )}
            >
              <Switch
                checked={pending?.pauseOnMetered ?? data.pauseOnMetered}
                disabled={!!pending}
                aria-label={t("metered.label")}
                onCheckedChange={(pauseOnMetered) => set({ pauseOnMetered })}
              />
            </SettingsRow>
          </SettingsPanel>
          {data.error && (
            <p className="text-destructive text-[13px]" role="alert">
              {t("applyError")} {t("retrying")}
            </p>
          )}
        </>
      )}
    </SettingsGroup>
  );
}

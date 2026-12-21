import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Input } from "@blinkdisk/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@blinkdisk/ui/select";
import { Switch } from "@blinkdisk/ui/switch";
import { SettingsRow } from "@desktop/components/settings";
import { useRelativeTime } from "@desktop/hooks/use-relative-time";
import {
  customInterval,
  type IntervalUnit,
  intervalParts,
  intervalUnits,
  type MaintenanceCycle,
  type MaintenanceStatus,
} from "@desktop/lib/maintenance";
import { TriangleAlertIcon } from "lucide-react";
import { useState } from "react";

const presets = {
  quick: [1800, 3600, 10800, 21600, 43200, 86400],
  full: [43200, 86400, 259200, 604800, 1209600, 2592000],
};

type CycleProps = {
  kind: MaintenanceCycle;
  status: MaintenanceStatus;
  disabled: boolean;
  pending: boolean;
  onSave: (
    cycle: MaintenanceStatus[MaintenanceCycle],
    done?: () => void,
  ) => void;
};

export function MaintenanceCycleRow({
  kind,
  status,
  disabled,
  pending,
  onSave,
}: CycleProps) {
  const { t } = useAppTranslation("settings.vault.maintenance");
  const [dialog, setDialog] = useState<"disable" | "custom" | null>(null);
  const cycle = status[kind];
  const next = kind === "full" ? status.nextFull : status.nextQuick;
  const last = kind === "full" ? status.lastFull : status.lastQuick;
  const nextTime = useRelativeTime(next);
  const lastTime = useRelativeTime(last);
  const options = presets[kind].includes(cycle.seconds)
    ? presets[kind]
    : [...presets[kind], cycle.seconds].sort((a, b) => a - b);

  function intervalLabel(seconds: number) {
    if (seconds === 604800) return t("interval.weekly");
    if (seconds % 60 !== 0) return t("interval.seconds", { count: seconds });
    const { amount, unit } = intervalParts(seconds);
    return t(`interval.${unit}`, { count: amount });
  }

  return (
    <SettingsRow fullWidth className="compact:py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-48 flex-1">
          <p className="text-sm font-medium">{t(`${kind}.title`)}</p>
          {cycle.enabled ? (
            <p className="text-muted-foreground mt-1 text-[13px] leading-5">
              {last && (
                <span title={new Date(last).toLocaleString()}>
                  {t("completed", { time: lastTime })} ·{" "}
                </span>
              )}
              {next && Date.parse(next) > Date.now() ? (
                <span title={new Date(next).toLocaleString()}>
                  {t("next", { time: nextTime })}
                </span>
              ) : (
                t("due")
              )}
            </p>
          ) : (
            <p className="mt-1 flex items-start gap-1.5 text-[13px] leading-5 text-amber-700 dark:text-amber-400">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
              {t(`${kind}.off`)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-4">
          {cycle.enabled && (
            <Select
              value={String(cycle.seconds)}
              disabled={disabled}
              onValueChange={(value) => {
                if (value === "custom") setDialog("custom");
                else if (value && Number(value) !== cycle.seconds)
                  onSave({ ...cycle, seconds: Number(value) });
              }}
            >
              <SelectTrigger
                aria-label={t(`${kind}.interval`)}
                className="h-9 w-44"
              >
                <SelectValue>{intervalLabel(cycle.seconds)}</SelectValue>
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {options.map((seconds) => (
                  <SelectItem key={seconds} value={String(seconds)}>
                    {intervalLabel(seconds)}
                  </SelectItem>
                ))}
                <SelectItem value="custom">{t("interval.custom")}</SelectItem>
              </SelectContent>
            </Select>
          )}
          <Switch
            aria-label={t(`${kind}.switch`)}
            checked={cycle.enabled}
            disabled={disabled}
            onCheckedChange={(enabled) => {
              if (enabled) onSave({ ...cycle, enabled });
              else setDialog("disable");
            }}
          />
        </div>
      </div>
      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setDialog(null);
        }}
      >
        <DialogContent className="w-[440px] gap-6" showCloseButton={!pending}>
          {dialog === "custom" ? (
            <CustomInterval
              kind={kind}
              initial={cycle.seconds}
              pending={pending}
              disabled={disabled}
              onCancel={() => setDialog(null)}
              onSave={(seconds) =>
                onSave({ ...cycle, seconds }, () => setDialog(null))
              }
            />
          ) : (
            <>
              <DialogHeader className="pr-5">
                <DialogTitle className="leading-6">
                  {t(`${kind}.disable`)}
                </DialogTitle>
                <DialogDescription className="leading-5">
                  {t(`${kind}.off`)}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  disabled={pending}
                  variant="secondary"
                  onClick={() => setDialog(null)}
                >
                  {t("cancel")}
                </Button>
                <Button
                  variant="warn"
                  disabled={disabled}
                  loading={pending}
                  onClick={() =>
                    onSave({ ...cycle, enabled: false }, () => setDialog(null))
                  }
                >
                  {t("turnOff")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </SettingsRow>
  );
}

function CustomInterval({
  kind,
  initial,
  pending,
  disabled,
  onSave,
  onCancel,
}: {
  kind: MaintenanceCycle;
  initial: number;
  pending: boolean;
  disabled: boolean;
  onSave: (seconds: number) => void;
  onCancel: () => void;
}) {
  const { t } = useAppTranslation("settings.vault.maintenance");
  const parts = intervalParts(initial);
  const [value, setValue] = useState(
    String(Math.max(1, Math.round(parts.amount))),
  );
  const [unit, setUnit] = useState<IntervalUnit>(parts.unit);
  const seconds = customInterval(value, unit);
  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (seconds && !disabled) onSave(seconds);
      }}
    >
      <DialogHeader className="pr-5">
        <DialogTitle className="leading-6">{t(`${kind}.custom`)}</DialogTitle>
        <DialogDescription>{t(`${kind}.description`)}</DialogDescription>
      </DialogHeader>
      <div>
        <div className="flex items-center gap-3">
          <span className="shrink-0">{t("interval.every")}</span>
          <Input
            type="number"
            min={1}
            max={Math.floor((365 * intervalUnits.days) / intervalUnits[unit])}
            step={1}
            required
            aria-label={t("interval.amount")}
            aria-invalid={!seconds}
            disabled={pending}
            value={value}
            onChange={(event) => setValue(event.currentTarget.value)}
          />
          <Select
            value={unit}
            disabled={pending}
            onValueChange={(value) => {
              if (value) setUnit(value);
            }}
          >
            <SelectTrigger
              className="w-32 shrink-0"
              aria-label={t("interval.unit")}
            >
              <SelectValue>{t(`interval.${unit}`)}</SelectValue>
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {Object.keys(intervalUnits).map((item) => (
                <SelectItem key={item} value={item}>
                  {t(`interval.${item}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {!seconds && (
          <p className="text-destructive mt-2 text-[13px]" role="alert">
            {t("interval.invalid")}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button
          type="button"
          disabled={pending}
          variant="secondary"
          onClick={onCancel}
        >
          {t("cancel")}
        </Button>
        <Button type="submit" disabled={!seconds || disabled} loading={pending}>
          {t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

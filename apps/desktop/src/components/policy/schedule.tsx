import { DynamicField } from "@blinkdisk/components/dynamic-field";
import {
  FormDisabledContext,
  useFieldContext,
  useStore,
} from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { SourceType } from "@blinkdisk/schemas/source";
import { Button } from "@blinkdisk/ui/button";
import { Cron } from "@desktop/components/cron";
import { SettingsCategory } from "@desktop/components/policy/category";
import { PolicyContext } from "@desktop/components/policy/context";
import { PolicyField } from "@desktop/components/policy/field";
import { focusNewPolicyItem } from "@desktop/components/policy/form-focus";
import {
  PolicyPauseAction,
  PolicyPauseNotice,
} from "@desktop/components/policy/pause";
import type { PolicyForm } from "@desktop/hooks/forms/use-policy-form";
import type { PolicyTarget } from "@desktop/lib/policy-target";
import { ChevronRightIcon, PlusIcon, TrashIcon } from "lucide-react";
import { useContext } from "react";

const intervalPresets = [
  ["NONE", "NONE"],
  [60 * 10, "10_MINUTES"],
  [60 * 15, "15_MINUTES"],
  [60 * 20, "20_MINUTES"],
  [60 * 30, "30_MINUTES"],
  [3600, "1_HOUR"],
  [3600 * 3, "3_HOURS"],
  [3600 * 6, "6_HOURS"],
  [3600 * 12, "12_HOURS"],
  [3600 * 24, "24_HOURS"],
] as const;

export function ScheduleSettings({
  form,
  sourceType,
  showAdvanced = true,
  onShowAdvanced,
  onSelectTarget,
}: {
  form: PolicyForm;
  sourceType?: SourceType;
  showAdvanced?: boolean;
  onShowAdvanced?: () => void;
  onSelectTarget: (target: PolicyTarget) => void;
}) {
  const { t, language } = useAppTranslation("policy.schedule");
  const { inherited, policy, target } = useContext(PolicyContext);
  const dirty = useStore(
    form.store,
    (state) => state.isDirty && !state.isDefaultValue,
  );

  const { trigger, interval, cron } = useStore(
    form.store,
    (state) => state.values.schedule,
  );
  const times = policy?.effective.schedule.times;
  const saved = policy?.defined.schedule;
  const clearsCustomTimes = !!(saved?.cron?.length || saved?.times?.length);
  const intervalItems = intervalPresets.map(([value, key]) => ({
    value: String(value),
    label: t(`interval.items.${key}`),
  }));
  const original = policy?.effective.schedule.interval;
  if (original && !intervalItems.some((item) => item.value === original)) {
    const seconds = Number(original);
    const [unit, scale] =
      seconds % 3600 === 0
        ? (["hour", 3600] as const)
        : seconds % 60 === 0
          ? (["minute", 60] as const)
          : (["second", 1] as const);
    const duration = new Intl.NumberFormat(language, {
      style: "unit",
      unit,
      unitDisplay: "long",
    }).format(seconds / scale);
    intervalItems.push({
      value: original,
      label: t("interval.custom", { duration }),
    });
  }

  return (
    <SettingsCategory
      id="schedule"
      title={t("title")}
      description={t("description")}
      action={
        target && target.kind !== "DRAFT_SOURCE" ? (
          <PolicyPauseAction target={target} sourceType={sourceType} />
        ) : null
      }
    >
      <div className="divide-y">
        <PolicyPauseNotice onSelectTarget={onSelectTarget} dirty={dirty} />
        <form.AppField name="schedule.trigger">
          {(field) => (
            <PolicyField>
              <field.Tabs
                label={{
                  title: t("trigger.label"),
                  description: t("trigger.description"),
                  innerClassName:
                    "flex-row flex-wrap items-center justify-between gap-2",
                }}
                className="h-10 w-56"
                items={[
                  {
                    value: "SCHEDULE",
                    label: t("trigger.items.SCHEDULE"),
                  },
                  {
                    value: "MANUAL",
                    label: t("trigger.items.MANUAL"),
                  },
                ]}
              />
            </PolicyField>
          )}
        </form.AppField>
        {trigger === "SCHEDULE" ? (
          <>
            <form.AppField name="schedule.interval">
              {(field) => (
                <PolicyField>
                  <field.Select
                    label={{
                      title: t("interval.label"),
                      description:
                        interval === "NONE" && inherited
                          ? t("interval.parent")
                          : interval === "NONE" &&
                              !cron?.length &&
                              !times?.length
                            ? t("interval.unscheduled")
                            : t("interval.description"),
                      innerClassName:
                        "flex-row flex-wrap items-center justify-between gap-2",
                    }}
                    triggerClassName="ph-no-capture ph-mask w-56 data-[size=default]:h-10"
                    contentClassName="ph-no-capture ph-mask"
                    placeholder={t("interval.placeholder")}
                    items={intervalItems}
                  />
                </PolicyField>
              )}
            </form.AppField>
            {times?.length ? (
              <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-4 text-sm compact:px-4 compact:py-2.5">
                <span className="font-medium">{t("times")}</span>
                <span className="text-muted-foreground tabular-nums">
                  {times
                    .map(({ hour, minute }) =>
                      new Date(2020, 0, 1, hour, minute).toLocaleTimeString(
                        undefined,
                        {
                          hour: "numeric",
                          minute: "2-digit",
                        },
                      ),
                    )
                    .join(", ")}
                </span>
              </div>
            ) : null}
            {showAdvanced ? (
              <form.AppField name="schedule.cron" mode="array">
                {() => (
                  <PolicyField>
                    <CronEditor form={form} label={t("cron.label")} />
                  </PolicyField>
                )}
              </form.AppField>
            ) : cron?.length && onShowAdvanced ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm compact:px-4 compact:py-2">
                <span className="font-medium">
                  {t("cron.count", { count: cron.length })}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={onShowAdvanced}
                >
                  {t("cron.view")}
                  <ChevronRightIcon />
                </Button>
              </div>
            ) : null}
          </>
        ) : clearsCustomTimes ? (
          <p className="text-muted-foreground px-5 py-3 text-[13px] leading-5 compact:px-4 compact:py-2">
            {t("trigger.clearsSchedules")}
          </p>
        ) : null}
      </div>
    </SettingsCategory>
  );
}

type CronEditorProps = {
  form: PolicyForm;
  label: string;
};

function CronEditor({ label, form }: CronEditorProps) {
  const { t } = useAppTranslation("policy.schedule");

  const disabledContext = useContext(FormDisabledContext);

  const field = useFieldContext<
    { id: string; expression: string }[] | undefined
  >();

  const value = useStore(field.store, (state) => state.value);

  return (
    <DynamicField
      title={label}
      description={t("cron.description")}
      innerClassName={
        value?.length
          ? undefined
          : "flex-row flex-wrap items-center justify-between gap-2"
      }
    >
      {value && value.length > 0 ? (
        <div className="mt-1 mb-2 flex min-w-0 flex-col gap-3">
          {value.map((cron, index) => (
            <form.Field
              key={cron.id}
              name={`schedule.cron[${index}].expression`}
            >
              {(subField) => (
                <div className="flex w-full flex-col gap-3">
                  {index !== 0 ? <hr className="w-full" /> : null}
                  <div className="flex w-full min-w-0 items-start justify-between gap-2">
                    <Cron
                      className="min-w-0 text-[13px]"
                      leadingZero={["minutes"]}
                      value={cron.expression}
                      setValue={(to) => subField.handleChange(to)}
                      disabled={disabledContext}
                    />
                    <Button
                      variant="ghost"
                      type="button"
                      size="icon-sm"
                      aria-label={t("cron.remove")}
                      title={t("cron.remove")}
                      className="ph-no-capture text-muted-foreground hover:text-destructive"
                      onClick={() => {
                        field.removeValue(index);
                      }}
                      disabled={disabledContext}
                    >
                      <TrashIcon />
                    </Button>
                  </div>
                </div>
              )}
            </form.Field>
          ))}
        </div>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        className="mt-1 w-fit"
        type="button"
        onClick={(event) => {
          field.pushValue({
            id: Math.random().toString(16),
            expression: "0 0 * * *",
          });
          focusNewPolicyItem(event.currentTarget);
        }}
        disabled={disabledContext}
      >
        <PlusIcon />
        {t("cron.add")}
      </Button>
    </DynamicField>
  );
}

// Modified from react-js-cron (MIT licensed)
// Original copyright (c) 2021 Xavier Rutayisire
// https://github.com/xrutayisire/react-js-cron

import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { cn } from "@blinkdisk/utils/class";
import {
  type CronSelection,
  getClockFormat,
  getCronStringFromValues,
  readCronSelection,
} from "@desktop/components/cron/converter";
import { Hours } from "@desktop/components/cron/fields/hours";
import { Minutes } from "@desktop/components/cron/fields/minutes";
import { MonthDays } from "@desktop/components/cron/fields/month-days";
import { Months } from "@desktop/components/cron/fields/months";
import { Period } from "@desktop/components/cron/fields/period";
import { WeekDays } from "@desktop/components/cron/fields/week-days";
import type {
  CronProps,
  Locale,
  Shortcuts,
} from "@desktop/components/cron/types";
import { setError } from "@desktop/components/cron/utils";
import { useEffect, useMemo, useState } from "react";

const defaultShortcuts: Shortcuts = [
  "@yearly",
  "@annually",
  "@monthly",
  "@weekly",
  "@daily",
  "@midnight",
  "@hourly",
];

export function Cron(props: CronProps) {
  const { t } = useAppTranslation("cron");

  const locale = t("component", {
    returnObjects: true,
  }) as unknown as Locale;

  const {
    value = "",
    setValue,
    onError,
    className,
    defaultPeriod = "day",
    allowEmpty = "for-default-value",
    humanizeLabels = true,
    humanizeValue = false,
    disabled = false,
    readOnly = false,
    leadingZero = false,
    shortcuts = defaultShortcuts,
    periodicityOnDoubleClick = true,
    mode = "multiple",
    allowedDropdowns = [
      "period",
      "months",
      "month-days",
      "week-days",
      "hours",
      "minutes",
    ],
    allowedPeriods = [
      "year",
      "month",
      "week",
      "day",
      "hour",
      "minute",
      "reboot",
    ],
    allowClear,
    dropdownsConfig,
    getPopupContainer,
  } = props;
  const [initialValue] = useState(value);
  const [edit, setEdit] = useState<{
    value: string;
    selection: CronSelection;
  }>();
  const parsed = useMemo(() => {
    if (
      !value &&
      (allowEmpty === "always" ||
        (allowEmpty === "for-default-value" && !initialValue))
    )
      return {};
    return readCronSelection(value, shortcuts);
  }, [value, shortcuts, allowEmpty, initialValue]);

  // A wildcard expression can represent several periods while the user is
  // choosing times. Keep that selection locally, without rewriting loaded rules.
  const selection = edit?.value === value ? edit.selection : parsed;
  const { months, monthDays, weekDays, hours, minutes } = selection ?? {};
  const periodForRender = selection?.period ?? defaultPeriod;
  const clockFormat = useMemo(() => getClockFormat(), []);

  useEffect(() => {
    if (selection === null) setError(onError, locale);
    else onError?.(undefined);
  }, [selection, onError, locale]);

  function update(change: CronSelection) {
    const next = { ...selection, ...change };
    const selectedPeriod = next.period ?? defaultPeriod;
    const expression = getCronStringFromValues(
      selectedPeriod,
      next.months,
      next.monthDays,
      next.weekDays,
      next.hours,
      next.minutes,
      humanizeValue,
      dropdownsConfig,
    );
    setEdit({ value: expression, selection: next });
    if (expression !== value) setValue(expression, { selectedPeriod });
  }

  if (!selection) {
    return (
      <div className="ph-no-capture ph-mask min-w-0 text-[13px]">
        <p className="text-muted-foreground">
          {t("policy:schedule.cron.unsupported")}
        </p>
        <code className="wrap-anywhere">{value}</code>
      </div>
    );
  }

  return (
    <div
      className={cn("ph-no-capture ph-mask flex flex-wrap gap-2", className)}
    >
      {allowedDropdowns.includes("period") && (
        <Period
          value={periodForRender}
          setValue={(period) => update({ period })}
          locale={locale}
          disabled={dropdownsConfig?.period?.disabled ?? disabled}
          readOnly={dropdownsConfig?.period?.readOnly ?? readOnly}
          shortcuts={shortcuts}
          allowedPeriods={allowedPeriods}
          allowClear={dropdownsConfig?.period?.allowClear ?? allowClear}
          getPopupContainer={getPopupContainer}
        />
      )}

      {periodForRender === "year" && allowedDropdowns.includes("months") && (
        <Months
          value={months}
          setValue={(months) => update({ months })}
          locale={locale}
          humanizeLabels={
            dropdownsConfig?.months?.humanizeLabels ?? humanizeLabels
          }
          disabled={dropdownsConfig?.months?.disabled ?? disabled}
          readOnly={dropdownsConfig?.months?.readOnly ?? readOnly}
          period={periodForRender}
          periodicityOnDoubleClick={
            dropdownsConfig?.months?.periodicityOnDoubleClick ??
            periodicityOnDoubleClick
          }
          mode={dropdownsConfig?.months?.mode ?? mode}
          allowClear={dropdownsConfig?.months?.allowClear ?? allowClear}
          filterOption={dropdownsConfig?.months?.filterOption}
          getPopupContainer={getPopupContainer}
        />
      )}

      {(periodForRender === "year" || periodForRender === "month") &&
        allowedDropdowns.includes("month-days") && (
          <MonthDays
            value={monthDays}
            setValue={(monthDays) => update({ monthDays })}
            locale={locale}
            weekDays={weekDays}
            disabled={dropdownsConfig?.["month-days"]?.disabled ?? disabled}
            readOnly={dropdownsConfig?.["month-days"]?.readOnly ?? readOnly}
            leadingZero={
              dropdownsConfig?.["month-days"]?.leadingZero ?? leadingZero
            }
            period={periodForRender}
            periodicityOnDoubleClick={
              dropdownsConfig?.["month-days"]?.periodicityOnDoubleClick ??
              periodicityOnDoubleClick
            }
            mode={dropdownsConfig?.["month-days"]?.mode ?? mode}
            allowClear={
              dropdownsConfig?.["month-days"]?.allowClear ?? allowClear
            }
            filterOption={dropdownsConfig?.["month-days"]?.filterOption}
            getPopupContainer={getPopupContainer}
          />
        )}

      {(periodForRender === "year" ||
        periodForRender === "month" ||
        periodForRender === "week") &&
        allowedDropdowns.includes("week-days") && (
          <WeekDays
            value={weekDays}
            setValue={(weekDays) => update({ weekDays })}
            locale={locale}
            humanizeLabels={
              dropdownsConfig?.["week-days"]?.humanizeLabels ?? humanizeLabels
            }
            monthDays={monthDays}
            disabled={dropdownsConfig?.["week-days"]?.disabled ?? disabled}
            readOnly={dropdownsConfig?.["week-days"]?.readOnly ?? readOnly}
            period={periodForRender}
            periodicityOnDoubleClick={
              dropdownsConfig?.["week-days"]?.periodicityOnDoubleClick ??
              periodicityOnDoubleClick
            }
            mode={dropdownsConfig?.["week-days"]?.mode ?? mode}
            allowClear={
              dropdownsConfig?.["week-days"]?.allowClear ?? allowClear
            }
            filterOption={dropdownsConfig?.["week-days"]?.filterOption}
            getPopupContainer={getPopupContainer}
          />
        )}

      <div className="flex min-w-0 flex-wrap gap-2">
        {periodForRender !== "minute" &&
          periodForRender !== "hour" &&
          allowedDropdowns.includes("hours") && (
            <Hours
              value={hours}
              setValue={(hours) => update({ hours })}
              locale={locale}
              disabled={dropdownsConfig?.hours?.disabled ?? disabled}
              readOnly={dropdownsConfig?.hours?.readOnly ?? readOnly}
              leadingZero={dropdownsConfig?.hours?.leadingZero ?? leadingZero}
              clockFormat={clockFormat}
              period={periodForRender}
              periodicityOnDoubleClick={
                dropdownsConfig?.hours?.periodicityOnDoubleClick ??
                periodicityOnDoubleClick
              }
              mode={dropdownsConfig?.hours?.mode ?? mode}
              allowClear={dropdownsConfig?.hours?.allowClear ?? allowClear}
              filterOption={dropdownsConfig?.hours?.filterOption}
              getPopupContainer={getPopupContainer}
            />
          )}

        {periodForRender !== "minute" &&
          allowedDropdowns.includes("minutes") && (
            <Minutes
              value={minutes}
              setValue={(minutes) => update({ minutes })}
              locale={locale}
              period={periodForRender}
              disabled={dropdownsConfig?.minutes?.disabled ?? disabled}
              readOnly={dropdownsConfig?.minutes?.readOnly ?? readOnly}
              leadingZero={dropdownsConfig?.minutes?.leadingZero ?? leadingZero}
              clockFormat={clockFormat}
              periodicityOnDoubleClick={
                dropdownsConfig?.minutes?.periodicityOnDoubleClick ??
                periodicityOnDoubleClick
              }
              mode={dropdownsConfig?.minutes?.mode ?? mode}
              allowClear={dropdownsConfig?.minutes?.allowClear ?? allowClear}
              filterOption={dropdownsConfig?.minutes?.filterOption}
              getPopupContainer={getPopupContainer}
            />
          )}
      </div>
    </div>
  );
}

// Modified from react-js-cron (MIT licensed)
// Original copyright (c) 2021 Xavier Rutayisire
// https://github.com/xrutayisire/react-js-cron

import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@blinkdisk/ui/select";
import { formatValue } from "@desktop/components/cron/converter";
import type { CustomSelectProps } from "@desktop/components/cron/types";
import { useCallback, useMemo } from "react";

export function CustomSelect(props: CustomSelectProps) {
  const { t } = useAppTranslation("cron.labels");
  const {
    value,
    optionsList,
    setValue,
    humanizeLabels,
    disabled,
    readOnly,
    leadingZero,
    clockFormat,
    unit,
    filterOption = () => true,
    placeholder,
  } = props;

  const stringValue = useMemo(() => {
    if (value && Array.isArray(value)) {
      return value.map((value: number) => value.toString());
    }
  }, [value]);

  const options = useMemo(() => {
    if (optionsList) {
      return optionsList
        .map((option, index) => {
          const number = unit.min === 0 ? index : index + 1;

          return {
            value: number.toString(),
            label: option,
          };
        })
        .filter(filterOption);
    }

    return [...Array(unit.total)]
      .map((_, index) => {
        const number = unit.min === 0 ? index : index + 1;

        return {
          value: number.toString(),
          label: formatValue(
            number,
            unit,
            humanizeLabels,
            leadingZero,
            clockFormat,
          ),
        };
      })
      .filter(filterOption);
  }, [
    optionsList,
    leadingZero,
    humanizeLabels,
    clockFormat,
    unit,
    filterOption,
  ]);

  const onOptionClick = useCallback(
    (values: string[]) => {
      if (readOnly) return;
      const newValue = values;

      if (newValue.length === unit.total) {
        setValue([]);
      } else {
        setValue(newValue.map((v) => Number(v)));
      }
    },
    [readOnly, setValue, unit.total],
  );

  const selected = options
    .filter((option) => stringValue?.includes(option.value))
    .map((option) => option.label)
    .join(", ");

  return (
    <Select
      items={options}
      value={stringValue || []}
      onValueChange={onOptionClick}
      disabled={disabled || readOnly}
      multiple
    >
      <SelectTrigger
        aria-label={t(unit.type)}
        title={selected || placeholder}
        className="ph-no-capture ph-mask w-auto max-w-48 gap-1 px-2.5 text-[13px] tabular-nums data-[size=default]:h-9"
      >
        <SelectValue className="min-w-0 truncate" placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="ph-no-capture ph-mask">
        {options.map((item) => (
          <SelectItem
            key={item.value}
            value={item.value}
            className="ph-no-capture"
          >
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

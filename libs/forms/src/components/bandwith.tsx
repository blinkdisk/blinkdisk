import {
  DynamicField,
  type DynamicFieldProps,
} from "@blinkdisk/components/dynamic-field";
import type { ZBandwithType } from "@blinkdisk/schemas/vault";
import { Input, type InputProps } from "@blinkdisk/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@blinkdisk/ui/select";
import { cn } from "@blinkdisk/utils/class";
import {
  FormDisabledContext,
  useFieldContext,
  useStore,
} from "@forms/use-app-form";
import React, { useContext } from "react";

const bandwidthUnits = [
  { value: "bps", label: "bps" },
  { value: "Kbps", label: "Kbps" },
  { value: "Mbps", label: "Mbps" },
  { value: "Gbps", label: "Gbps" },
] as const satisfies { value: string; label: string }[];

const Bandwith = React.forwardRef<
  HTMLInputElement,
  InputProps & { label: DynamicFieldProps }
>(({ className, label, disabled, ...props }, ref) => {
  const field = useFieldContext<ZBandwithType | undefined>();
  const disabledContext = useContext(FormDisabledContext);
  const formValue = useStore(field.store, (state) => state.value);

  return (
    <DynamicField
      {...label}
      innerClassName={cn(
        "flex-row justify-between items-center",
        label.innerClassName,
      )}
      errors={field.state.meta.errors}
      name={field.name}
    >
      <div className="flex items-center gap-2">
        <Input
          className={cn("w-20 text-center", className)}
          ref={ref}
          type="number"
          id={field.name}
          name={field.name}
          value={formValue?.value !== undefined ? formValue.value : ""}
          onBlur={() => field.handleBlur()}
          onChange={(
            e:
              | React.ChangeEvent<HTMLInputElement>
              | React.ChangeEvent<HTMLTextAreaElement>,
          ) =>
            field.handleChange({
              value:
                "valueAsNumber" in e.target &&
                !Number.isNaN(e.target.valueAsNumber)
                  ? e.target.valueAsNumber
                  : e.target.value !== ""
                    ? Number(e.target.value)
                    : undefined,
              unit: formValue?.unit || "Mbps",
            })
          }
          disabled={disabledContext || disabled}
          {...props}
        />
        <Select
          value={formValue?.unit || "Mbps"}
          disabled={disabledContext || disabled}
          onValueChange={(to) => {
            field.handleChange({
              value: formValue?.value,
              unit: to as ZBandwithType["unit"],
            });
            field.handleBlur();
          }}
          items={bandwidthUnits}
        >
          <SelectTrigger className="gap-1">
            <SelectValue placeholder="" />
          </SelectTrigger>
          <SelectContent>
            {bandwidthUnits.map((unit) => (
              <SelectItem key={unit.value} value={unit.value}>
                {unit.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </DynamicField>
  );
});

Bandwith.displayName = "Bandwith";

export { Bandwith };

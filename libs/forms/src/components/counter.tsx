import {
  DynamicField,
  type DynamicFieldProps,
} from "@blinkdisk/components/dynamic-field";
import { Button } from "@blinkdisk/ui/button";
import { Input, type InputProps } from "@blinkdisk/ui/input";
import { cn } from "@blinkdisk/utils/class";
import { FormDisabledContext, useFieldContext } from "@forms/use-app-form";
import { MinusIcon, PlusIcon } from "lucide-react";
import React, { useContext } from "react";

const Counter = React.forwardRef<
  HTMLInputElement,
  InputProps & {
    label: DynamicFieldProps;
    decreaseLabel?: string;
    increaseLabel?: string;
  }
>(
  (
    { className, label, disabled, decreaseLabel, increaseLabel, ...props },
    ref,
  ) => {
    const field = useFieldContext<number>();
    const disabledContext = useContext(FormDisabledContext);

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
          <Button
            aria-label={decreaseLabel ?? "Decrease"}
            aria-controls={field.name}
            onClick={() => field.handleChange((field.state.value || 0) - 1)}
            type="button"
            size="icon-sm"
            variant="secondary"
            disabled={
              disabledContext ||
              disabled ||
              (props.min !== undefined &&
                (field.state.value || 0) <= Number(props.min))
            }
          >
            <MinusIcon />
          </Button>
          <Input
            className={cn("w-16 text-center", className)}
            ref={ref}
            type="number"
            id={field.name}
            aria-invalid={field.state.meta.errors.length > 0}
            name={field.name}
            value={field.state.value ?? ""}
            onBlur={() => field.handleBlur()}
            onChange={(
              e:
                | React.ChangeEvent<HTMLInputElement>
                | React.ChangeEvent<HTMLTextAreaElement>,
            ) =>
              field.handleChange(
                "valueAsNumber" in e.target
                  ? e.target.valueAsNumber
                  : Number(e.target.value),
              )
            }
            disabled={disabledContext || disabled}
            {...props}
          />
          <Button
            aria-label={increaseLabel ?? "Increase"}
            aria-controls={field.name}
            onClick={() => field.handleChange((field.state.value || 0) + 1)}
            type="button"
            size="icon-sm"
            variant="secondary"
            disabled={
              disabledContext ||
              disabled ||
              (props.max !== undefined &&
                (field.state.value || 0) >= Number(props.max))
            }
          >
            <PlusIcon />
          </Button>
        </div>
      </DynamicField>
    );
  },
);

Counter.displayName = "Counter";

export { Counter };

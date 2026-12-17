import {
  DynamicField,
  type DynamicFieldProps,
} from "@blinkdisk/components/dynamic-field";
import { InputOTP, type InputOTPProps } from "@blinkdisk/ui/input-otp";
import { FormDisabledContext, useFieldContext } from "@forms/use-app-form";
import React, { useContext } from "react";

const Code = React.forwardRef<
  HTMLInputElement,
  { label?: DynamicFieldProps } & InputOTPProps
>(({ label, disabled, ...props }, ref) => {
  const field = useFieldContext<string>();
  const disabledContext = useContext(FormDisabledContext);

  return (
    <DynamicField
      {...(label ?? {})}
      errors={field.state.meta.errors}
      name={field.name}
    >
      <InputOTP
        {...props}
        ref={ref}
        id={field.name}
        name={field.name}
        value={field.state.value}
        onBlur={() => field.handleBlur()}
        onChange={(value: string) => field.handleChange(value.toUpperCase())}
        containerClassName="group flex items-center has-[:disabled]:opacity-30"
        pasteTransformer={(t) => t.replace(/\s|-/g, "")}
        disabled={disabledContext || disabled}
      />
    </DynamicField>
  );
});

Code.displayName = "Code";

export { Code };

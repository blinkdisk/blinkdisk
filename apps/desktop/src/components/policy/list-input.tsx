import { Field, FieldError } from "@blinkdisk/ui/field";
import { Input, type InputProps } from "@blinkdisk/ui/input";
import { cn } from "@blinkdisk/utils/class";
import { useId } from "react";

export function PolicyListInput({
  className,
  error,
  ...props
}: InputProps & { error?: string }) {
  const errorId = useId();
  return (
    <Field>
      <Input
        className={cn("ph-no-capture ph-mask", className)}
        data-policy-item
        spellCheck={false}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        {...props}
      />
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </Field>
  );
}

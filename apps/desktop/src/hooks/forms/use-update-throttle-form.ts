import { settleMutation } from "@blinkdisk/forms/settle-mutation";
import { useAppForm, useStore } from "@blinkdisk/forms/use-app-form";
import {
  ZVaultThrottle,
  type ZVaultThrottleType,
} from "@blinkdisk/schemas/vault";
import { useUpdateThrottle } from "@desktop/hooks/mutations/core/use-update-throttle";
import {
  type CoreThrottle,
  convertThrottleFromCore,
  limitsChanged,
  rateChanged,
} from "@desktop/lib/throttle";
import { useCallback, useEffect, useRef, useState } from "react";

const directions = ["upload", "download"] as const;

export function useUpdateThrottleForm(throttle: CoreThrottle) {
  const { mutateAsync, isError, isSuccess, variables } = useUpdateThrottle();
  const [baseline, setBaseline] = useState(() =>
    convertThrottleFromCore(throttle),
  );
  const lastLoaded = useRef(throttle);

  const form = useAppForm({
    defaultValues: baseline,
    validators: {
      onSubmit: ZVaultThrottle,
    },
    listeners: {
      onChange: ({ fieldApi, formApi }) => {
        for (const direction of directions) {
          const limit = `${direction}.limit` as const;
          if (
            fieldApi.name === `${direction}.enabled` &&
            !formApi.state.values[direction].enabled &&
            formApi.state.fieldMeta[limit]?.errors.length
          ) {
            formApi.resetField(limit);
          }
        }
      },
    },
    onSubmit: async ({ value }) => {
      const saved = await mutateAsync({ values: value, baseline });
      applyLimits(value, convertThrottleFromCore(saved));
    },
  });

  const values = useStore(form.store, (state) => state.values);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const applyLimits = useCallback(
    (before: ZVaultThrottleType, next: ZVaultThrottleType): void => {
      // Keep edits made since the request, while accepting newer values for
      // directions the user didn't change.
      const draft = form.state.values;
      setBaseline(next);
      form.reset(next);
      for (const direction of directions) {
        if (rateChanged(draft[direction], before[direction])) {
          form.setFieldValue(direction, draft[direction]);
        }
      }
    },
    [form],
  );

  useEffect(() => {
    if (submitting || lastLoaded.current === throttle) return;
    lastLoaded.current = throttle;
    const next = convertThrottleFromCore(throttle);
    if (limitsChanged(next, baseline)) applyLimits(baseline, next);
  }, [applyLimits, baseline, submitting, throttle]);

  const isDirty = limitsChanged(values, baseline);
  function save() {
    if (form.state.isSubmitting || !limitsChanged(form.state.values, baseline))
      return;
    return settleMutation(form.handleSubmit());
  }

  return {
    form,
    values,
    isDirty,
    save,
    saveFailed: isError && !limitsChanged(values, variables.values),
    saved: isSuccess && !isDirty,
  };
}

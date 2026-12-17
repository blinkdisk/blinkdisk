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
  rateChanged,
} from "@desktop/lib/throttle";
import { useEffect, useRef } from "react";

export function useUpdateThrottleForm(
  throttle: CoreThrottle,
  direction: keyof ZVaultThrottleType,
) {
  const { mutateAsync, isError, isSuccess, variables, reset } =
    useUpdateThrottle();
  const baseline = useRef(convertThrottleFromCore(throttle));
  const pending = useRef(false);
  const queued = useRef<ZVaultThrottleType | null>(null);
  const limit = `${direction}.limit` as const;

  const form = useAppForm({
    defaultValues: baseline.current,
    validators: { onSubmit: ZVaultThrottle },
    listeners: {
      onBlur: ({ fieldApi }) => {
        if (fieldApi.name === limit) void save();
      },
      onChange: ({ fieldApi, formApi }) => {
        if (fieldApi.name !== `${direction}.enabled`) return;
        if (
          !formApi.state.values[direction].enabled &&
          formApi.state.fieldMeta[limit]?.errors.length
        ) {
          formApi.resetField(limit);
        }
        // The switch's change listener runs before the form clears submit errors.
        queueMicrotask(() => void save());
      },
    },
    onSubmit: async ({ value, formApi }) => {
      const saved = await mutateAsync({
        values: { ...baseline.current, [direction]: value[direction] },
        baseline: baseline.current,
      });
      const next = convertThrottleFromCore(saved);
      // Keep the chosen unit, even if the core's byte count could be expressed in a larger unit.
      if (value[direction].enabled) next[direction] = value[direction];
      baseline.current = next;
      const draft = formApi.state.values[direction];
      formApi.reset(next);
      if (draft !== value[direction]) formApi.setFieldValue(direction, draft);
    },
  });

  const value = useStore(form.store, (state) => state.values[direction]);
  const saving = useStore(form.store, (state) => state.isSubmitting);
  useEffect(() => {
    if (!isSuccess) return;
    const timer = setTimeout(reset, 2200);
    return () => clearTimeout(timer);
  }, [isSuccess, reset]);

  useEffect(() => {
    if (pending.current) return;
    const incoming = convertThrottleFromCore(throttle);
    if (!rateChanged(incoming[direction], baseline.current[direction])) return;
    const editing = rateChanged(
      form.state.values[direction],
      baseline.current[direction],
    );
    baseline.current = incoming;
    if (!editing) form.reset(incoming);
  }, [direction, form, throttle]);

  async function save(): Promise<void> {
    const draft = form.state.values;
    if (pending.current) {
      // Only a committed change queues a write. Never submit the next keystroke.
      queued.current = draft;
      return;
    }
    if (!rateChanged(draft[direction], baseline.current[direction])) return;
    pending.current = true;
    await settleMutation(form.handleSubmit());
    const next = queued.current;
    pending.current = false;
    queued.current = null;
    if (
      next &&
      rateChanged(next[direction], draft[direction]) &&
      !rateChanged(next[direction], form.state.values[direction])
    )
      await save();
  }

  return {
    form,
    enabled: value.enabled,
    save,
    saving,
    saveFailed: isError && !rateChanged(value, variables.values[direction]),
    saved: isSuccess && !rateChanged(value, baseline.current[direction]),
  };
}

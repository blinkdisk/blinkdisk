import { settleMutation } from "@blinkdisk/forms/settle-mutation";
import { useAppForm, useStore } from "@blinkdisk/forms/use-app-form";
import { ZUpdateVaultForm } from "@blinkdisk/schemas/vault";
import { useUpdateVault } from "@desktop/hooks/mutations/use-update-vault";
import { useEffect, useRef } from "react";

export function useUpdateVaultForm(name: string) {
  const { mutateAsync, isError, isSuccess, variables } = useUpdateVault();
  const confirmed = useRef(name);
  const pending = useRef<string | null>(null);
  const queued = useRef<string | null>(null);
  const form = useAppForm({
    defaultValues: { name },
    validators: {
      onSubmit: ZUpdateVaultForm,
    },
    onSubmit: async ({ value, formApi }) => {
      await mutateAsync(value);
      confirmed.current = value.name;
      if (formApi.state.values.name === value.name) formApi.reset(value);
    },
  });

  useEffect(() => {
    const previous = confirmed.current;
    confirmed.current = name;
    if (
      previous !== name &&
      !form.state.isSubmitting &&
      form.state.values.name === previous
    ) {
      form.reset({ name });
    }
  }, [form, name]);

  async function save(): Promise<void> {
    const draft = form.state.values.name;
    if (pending.current !== null) {
      // Only a second blur or Enter queues a save. Typing alone never does.
      queued.current = draft;
      return;
    }
    if (draft === confirmed.current) return;

    pending.current = draft;
    await settleMutation(form.handleSubmit());
    const next = queued.current;
    pending.current = null;
    queued.current = null;
    if (next !== null && next !== draft && next === form.state.values.name) {
      await save();
    }
  }

  const draft = useStore(form.store, (state) => state.values.name);
  const saving = useStore(form.store, (state) => state.isSubmitting);
  return {
    form,
    save,
    saving,
    saveFailed: isError && variables?.name === draft && draft !== name,
    saved: isSuccess && variables?.name === draft && draft === name,
  };
}

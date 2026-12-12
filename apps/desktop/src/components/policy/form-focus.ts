export function focusFormError(form: HTMLFormElement | null) {
  if (!form) return;
  requestAnimationFrame(() => {
    if (!form.isConnected) return;
    const field = form
      .querySelector('[data-slot="field-error"]')
      ?.closest('[data-slot="field"]');
    const control =
      field?.querySelector<HTMLElement>(
        'input:not([type="hidden"]):enabled, textarea:enabled',
      ) ??
      field?.querySelector<HTMLElement>("button:enabled") ??
      form.querySelector<HTMLElement>("[data-form-error]");
    control?.focus({ preventScroll: true });
    (field || control)?.scrollIntoView({ block: "nearest" });
  });
}

export function focusNewPolicyItem(button: HTMLButtonElement) {
  const field = button.closest('[data-slot="field"]');
  requestAnimationFrame(() => {
    if (!field?.isConnected || document.activeElement !== button) return;
    const items = field.querySelectorAll<HTMLElement>("[data-policy-item]");
    items[items.length - 1]?.focus();
  });
}

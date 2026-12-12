import { settleMutation } from "@blinkdisk/forms/settle-mutation";
import { useAppForm } from "@blinkdisk/forms/use-app-form";
import { ZUpdateAccount } from "@blinkdisk/schemas/accounts";
import { useUpdateAccount } from "@desktop/hooks/mutations/use-update-account";
import { useAccount } from "@desktop/hooks/queries/use-account";

function splitName(name: string) {
  const fullName = name.trim();
  const separator = fullName.search(/\s/);
  if (separator === -1) return { firstName: fullName, lastName: "" };
  return {
    firstName: fullName.slice(0, separator),
    lastName: fullName.slice(separator).trimStart(),
  };
}

export function useUpdateAccountForm() {
  const account = useAccount();
  const { mutateAsync, isError, isPaused } = useUpdateAccount((saved) => {
    const { firstName, lastName } = form.state.values;
    if (
      firstName.trim() === saved.firstName &&
      lastName.trim() === saved.lastName
    )
      form.reset(saved);
  });

  const form = useAppForm({
    defaultValues: {
      ...splitName(account.data?.name ?? ""),
      email: account.data?.email ?? "",
    },
    validators: {
      onSubmit: ZUpdateAccount,
    },
    onSubmit: ({ value }) =>
      settleMutation(mutateAsync(ZUpdateAccount.parse(value))),
  });

  return { form, account, saveFailed: isError, isPaused };
}

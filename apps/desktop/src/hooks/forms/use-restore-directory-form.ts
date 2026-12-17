import { settleMutation } from "@blinkdisk/forms/settle-mutation";
import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZRestoreDirectory,
  type ZRestoreDirectoryType,
} from "@blinkdisk/schemas/directory";
import { useStartRestore } from "@desktop/hooks/mutations/core/use-start-restore";
import { useDirectoryEmptyOptions } from "@desktop/hooks/queries/use-directory-empty";
import { useQueryClient } from "@tanstack/react-query";

export function useRestoreDirectoryForm({
  objectId,
  label,
  onSuccess,
}: {
  objectId: string | undefined;
  label?: string;
  onSuccess?: () => void;
}) {
  const queryClient = useQueryClient();
  const directoryEmptyOptions = useDirectoryEmptyOptions();
  const { mutateAsync: startRestore } = useStartRestore({
    onSuccess: () => {
      form.reset();
      onSuccess?.();
    },
  });

  const form = useAppForm({
    defaultValues: {
      type: "UNPACKED",
      filePath: "",
      directoryPath: "",
      compress: false,
      confirmed: false,
    } as ZRestoreDirectoryType,
    validators: {
      onSubmit: ZRestoreDirectory,
      onSubmitAsync: async ({ value }) => {
        if (value.type === "UNPACKED") {
          const options = directoryEmptyOptions(value.directoryPath);
          try {
            // Recheck on submit and update the dialog if the destination changed.
            await queryClient.cancelQueries({ queryKey: options.queryKey });
            const isEmpty = await queryClient.fetchQuery(options);
            if (!isEmpty && !value.confirmed)
              return { code: "CONFIRMATION_REQUIRED" };
          } catch {
            return { code: "DIRECTORY_CHECK_FAILED" };
          }
        }
      },
    },
    onSubmit: async ({ value }) => {
      if (!objectId) return;

      await settleMutation(
        startRestore({ variant: "directory", values: value, objectId, label }),
      );
    },
  });

  return form;
}

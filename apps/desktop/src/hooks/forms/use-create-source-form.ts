import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZCreateSourceForm,
  type ZCreateSourceFormType,
} from "@blinkdisk/schemas/source";

type SourceAction = "CREATE" | "POLICY" | "FORCE";

export function useCreateSourceForm({
  onSubmit,
  onSubmitInvalid,
  defaultValues,
}: {
  onSubmit: (args: {
    value: ZCreateSourceFormType;
    meta: SourceAction;
  }) => Promise<void>;
  onSubmitInvalid: () => void;
  defaultValues?: Partial<ZCreateSourceFormType> | null;
}) {
  const form = useAppForm({
    defaultValues: {
      name: "",
      path: "",
      type: "directory",
      ...(defaultValues || {}),
    },
    validators: {
      onSubmit: ZCreateSourceForm,
    },
    onSubmitMeta: "CREATE" as SourceAction,
    onSubmitInvalid,
    onSubmit,
  });

  return form;
}

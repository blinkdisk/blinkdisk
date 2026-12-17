import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZExclusionForm,
  type ZExclusionFormType,
} from "@blinkdisk/schemas/policy";
import {
  buildExclusionRule,
  formatExclusionPath,
  getBrokenExclusionRule,
  parseExclusionRule,
} from "@desktop/lib/exclusion";
import { useMemo } from "react";

export function normalizeExclusionExtension(input: string) {
  const extension = input.trim().replace(/^\*?\./, "");
  if (!extension || extension.startsWith(".") || /[\\/*?[\]]/.test(extension))
    return;
  return extension;
}

export function useEditExclusionForm(
  rule: string | undefined,
  root: string | undefined,
  onSubmit?: (rule: string) => void,
  onSubmitInvalid?: () => void,
) {
  const parsed = useMemo(
    () => (rule ? parseExclusionRule(rule) : null),
    [rule],
  );

  const path = useMemo(() => {
    if (!rule || parsed?.type !== "PATH" || !parsed.path) return "";
    const broken = getBrokenExclusionRule(rule, root);
    return broken ? broken.input : formatExclusionPath(parsed.path, root);
  }, [rule, parsed, root]);

  const form = useAppForm({
    defaultValues: {
      type: parsed?.type || (root ? "PATH" : "NAME"),
      matchType: parsed?.matchType || "EXACT",
      pattern: parsed?.pattern || "",
      extension: parsed?.extension || "",
      foldersOnly: parsed?.foldersOnly || false,
      path,
    } as ZExclusionFormType,
    validators: {
      onSubmit: ZExclusionForm,
    },
    onSubmitInvalid,
    onSubmit: async ({ value }) => {
      if (value.type !== "EXTENSION")
        return onSubmit?.(buildExclusionRule(value, root));
      if (
        rule &&
        parsed?.type === "EXTENSION" &&
        value.extension === parsed.extension
      ) {
        return onSubmit?.(rule);
      }
      const extension = normalizeExclusionExtension(value.extension);
      if (extension) onSubmit?.(buildExclusionRule({ ...value, extension }));
    },
  });

  return form;
}

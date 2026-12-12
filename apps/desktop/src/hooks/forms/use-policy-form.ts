import { useAppForm } from "@blinkdisk/forms/use-app-form";
import { ZPolicy, type ZPolicyType } from "@blinkdisk/schemas/policy";
import { PolicyContext } from "@desktop/components/policy/context";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { emptyPolicy, pickDefinedFields } from "@desktop/lib/policy";
import { policyTargetId } from "@desktop/lib/policy-target";
import type { AnyFieldApi, AnyFormApi } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useContext, useMemo } from "react";
import { z } from "zod";

const POLICY_FORM_SECTIONS = [
  "schedule",
  "retention",
  "files",
  "compression",
] as const;

export type PolicyFormSection = (typeof POLICY_FORM_SECTIONS)[number];

export type PolicyDefinedFields = Partial<Record<PolicyFormSection, string[]>>;

export type PolicyFormValues = ZPolicyType & {
  definedFields?: PolicyDefinedFields;
};

const ZPolicyDefinedFields = z.object({
  schedule: z.string().array().optional(),
  retention: z.string().array().optional(),
  files: z.string().array().optional(),
  compression: z.string().array().optional(),
});

const ZPolicyForm = ZPolicy.extend({
  definedFields: ZPolicyDefinedFields.optional(),
});

function getPolicyFormSchema(defaults: PolicyFormValues) {
  // Imported policies may contain patterns the editor doesn't create. Keep
  // them intact and validate only new entries, including hidden advanced rows.
  return ZPolicyForm.superRefine(({ files, compression }, ctx) => {
    files.exclusionRuleFiles?.forEach(({ filename }, index) => {
      if (
        defaults.files.exclusionRuleFiles?.some(
          (item) => item.filename === filename,
        )
      )
        return;
      if (
        !filename.trim() ||
        /[\\/]/.test(filename) ||
        filename === "." ||
        filename === ".."
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["files", "exclusionRuleFiles", index, "filename"],
          message: "invalid_rule_filename",
        });
      }
    });

    for (const list of ["extensionAllowlist", "extensionDenylist"] as const) {
      compression[list]?.forEach((extension, index) => {
        if (defaults.compression[list]?.includes(extension)) return;
        if (!/^\.?[^.\\/*?\s]+$/.test(extension)) {
          ctx.addIssue({
            code: "custom",
            path: ["compression", list, index],
            message: "invalid_extension",
          });
        }
      });
    }
  });
}

type PolicyQueryValue = {
  defined: ZPolicyType;
  effective: ZPolicyType;
  definedFields: PolicyDefinedFields;
};

type PolicySubmitMeta = {
  activate?: (policy: ZPolicyType) => Promise<unknown>;
};

export function usePolicyForm(onInvalid: (advanced: boolean) => void) {
  const { inherited, mutate, policy, target } = useContext(PolicyContext);
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const defaultValues = useMemo(
    () => getPolicyFormDefaultValues(policy),
    [policy],
  );
  const schema = useMemo(
    () => getPolicyFormSchema(defaultValues),
    [defaultValues],
  );

  const form = useAppForm({
    defaultValues,
    validators: {
      onSubmit: schema,
    },
    listeners: {
      onChange: ({ formApi, fieldApi }) => {
        if (!inherited) return;
        markPolicyFieldDefined({ formApi, fieldApi });
      },
    },
    onSubmitInvalid: ({ formApi }) => {
      const advanced = Object.entries(formApi.state.fieldMeta).some(
        ([name, meta]) =>
          meta?.errors.length &&
          /^(retention\.|compression\.|schedule\.cron|files\.(exclusionRuleFiles|maxFileSize))/.test(
            name,
          ),
      );
      onInvalid(advanced);
    },
    onSubmitMeta: {} as PolicySubmitMeta,
    onSubmit: async ({ value, meta, formApi }) => {
      if (!policy || !mutate || !target) return;
      const next = getPolicyFromFormValues(value, policy.defined, inherited);
      if (meta.activate) {
        if (target.kind === "DRAFT_SOURCE") await meta.activate(next);
        return;
      }

      await mutate(next);
      if (formApi.state.values !== value) return;

      // Saving an override removal can change the effective value. The mutation
      // awaits the policy refetch, so reset from that result when available.
      const saved = queryClient.getQueryData<PolicyQueryValue>(
        queryKeys.policy.target(vaultId, policyTargetId(target)),
      );
      formApi.reset(
        saved && saved !== policy ? getPolicyFormDefaultValues(saved) : value,
      );
    },
  });

  return form;
}

export type PolicyForm = ReturnType<typeof usePolicyForm>;

export function getPolicyDefinedFieldPath(fieldName: string):
  | {
      section: PolicyFormSection;
      field: string;
    }
  | undefined {
  if (fieldName.startsWith("definedFields")) return undefined;

  const [section, rest] = fieldName.replace(/\[\d+\]/g, "").split(".");

  if (!isPolicyFormSection(section) || !rest) return undefined;

  const field = rest.split(".")[0];
  if (!field) return undefined;

  return {
    section,
    field,
  };
}

export function setPolicyFieldDefined({
  formApi,
  section,
  field,
  defined,
}: {
  formApi: AnyFormApi;
  section: PolicyFormSection;
  field: string;
  defined: boolean;
}) {
  const definedFields =
    (formApi.getFieldValue("definedFields") as PolicyDefinedFields) || {};
  const sectionFields = definedFields[section] || [];
  if (sectionFields.includes(field) === defined) return;

  if (!defined) {
    const path = `${section}.${field}`;
    // Resetting a list alone leaves nested inputs' validation state behind.
    for (const name of Object.keys(formApi.state.fieldMeta)) {
      if (name.startsWith(`${path}[`) || name.startsWith(`${path}.`)) {
        formApi.resetField(name);
      }
    }
    // resetField retains the current value when no default is defined.
    if (formApi.options.defaultValues?.[section]?.[field] === undefined) {
      formApi.setFieldValue(path, undefined);
    }
    formApi.resetField(path);
  }

  const nextFields = defined
    ? [...sectionFields, field]
    : sectionFields.filter((value) => value !== field);
  const original = formApi.options.defaultValues?.definedFields?.[section] as
    | string[]
    | undefined;
  const restored =
    original?.length === nextFields.length &&
    original.every((name) => nextFields.includes(name));
  formApi.setFieldValue("definedFields", {
    ...definedFields,
    [section]: restored ? original : nextFields,
  });
}

function markPolicyFieldDefined({
  formApi,
  fieldApi,
}: {
  formApi: AnyFormApi;
  fieldApi: AnyFieldApi;
}) {
  const path = getPolicyDefinedFieldPath(fieldApi.name);
  if (!path || fieldApi.state.meta.isDefaultValue) return;

  setPolicyFieldDefined({
    formApi,
    section: path.section,
    field: path.field,
    defined: true,
  });
}

function isPolicyFormSection(
  value: string | undefined,
): value is PolicyFormSection {
  return POLICY_FORM_SECTIONS.some((section) => section === value);
}

function getPolicyFormDefaultValues(
  policy: PolicyQueryValue | null | undefined,
): PolicyFormValues {
  const defined = policy?.defined || emptyPolicy;
  const effective = policy?.effective || defined;

  return {
    ...defined,
    name: defined.name,
    emoji: defined.emoji || undefined,
    retention: {
      ...effective.retention,
    },
    files: {
      ...effective.files,
      excludeCacheDirs: effective.files.excludeCacheDirs || false,
    },
    schedule: {
      ...effective.schedule,
      // These collections are merged by the core. Editing a sibling field
      // must not turn a parent's entries into permanent local overrides.
      times: defined.schedule.times ?? effective.schedule.times,
      trigger: effective.schedule.trigger || "SCHEDULE",
      interval: effective.schedule.interval || "NONE",
    },
    compression: {
      ...effective.compression,
      extensionAllowlist:
        defined.compression.extensionAllowlist ??
        effective.compression.extensionAllowlist,
      extensionDenylist:
        defined.compression.extensionDenylist ??
        effective.compression.extensionDenylist,
      algorithm: effective.compression.algorithm || "",
    },
    definedFields: policy?.definedFields,
  };
}

function getPolicyFromFormValues(
  values: PolicyFormValues,
  definedPolicy: ZPolicyType,
  inherited: boolean,
): ZPolicyType {
  return {
    ...definedPolicy,
    name: values.name,
    emoji: values.emoji,
    retention: inherited
      ? pickDefinedFields(
          values.retention,
          values.definedFields?.retention || [],
        )
      : values.retention,
    files: inherited
      ? pickDefinedFields(values.files, values.definedFields?.files || [])
      : values.files,
    schedule: inherited
      ? pickDefinedFields(values.schedule, values.definedFields?.schedule || [])
      : values.schedule,
    compression: inherited
      ? pickDefinedFields(
          values.compression,
          values.definedFields?.compression || [],
        )
      : values.compression,
  };
}

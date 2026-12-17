import { DynamicField } from "@blinkdisk/components/dynamic-field";
import { useStore } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import {
  isFileLikeSource,
  type SourceType,
  ZCreateSourceForm,
} from "@blinkdisk/schemas/source";
import { Input } from "@blinkdisk/ui/input";
import { SettingsCategory } from "@desktop/components/policy/category";
import { SourceIconPicker } from "@desktop/components/sources/icon-picker";
import type { PolicyForm } from "@desktop/hooks/forms/use-policy-form";

type SourceGeneralSettingsProps = {
  form: PolicyForm;
  path: string;
  type?: SourceType;
};

export function SourceGeneralSettings({
  form,
  path,
  type = "directory",
}: SourceGeneralSettingsProps) {
  const { t } = useAppTranslation("settings.folder.general");
  const emoji = useStore(form.store, (state) => state.values.emoji);

  return (
    <SettingsCategory
      id="general"
      title={t("title")}
      description={t("description")}
    >
      <div className="grid gap-4 px-5 py-4 compact:gap-2 compact:px-4 compact:py-3">
        <div className="flex items-start gap-4">
          <SourceIconPicker
            type={type}
            emoji={emoji}
            onChange={(value) => form.setFieldValue("emoji", value)}
          />
          <form.AppField
            name="name"
            validators={{
              onSubmit: ({ value, fieldApi }) => {
                if (!fieldApi.state.meta.isDirty) return;
                return ZCreateSourceForm.shape.name.safeParse(value ?? "").error
                  ?.issues;
              },
            }}
          >
            {(field) => (
              <field.Text
                label={{ title: t("name.label"), required: true }}
                placeholder={t("name.placeholder")}
                aria-invalid={field.state.meta.errors.length > 0}
                className="ph-no-capture ph-mask"
              />
            )}
          </form.AppField>
        </div>
        <DynamicField
          name="source-path"
          title={t(isFileLikeSource(type) ? "path.fileLabel" : "path.label")}
        >
          <Input
            id="source-path"
            className="ph-no-capture ph-mask bg-muted text-muted-foreground"
            title={path}
            value={path}
            readOnly
          />
        </DynamicField>
      </div>
    </SettingsCategory>
  );
}

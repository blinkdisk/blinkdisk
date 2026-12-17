import { settleMutation } from "@blinkdisk/forms/settle-mutation";
import { useStore } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import {
  isFileLikeSource,
  type SourceType,
  type ZCreateSourceFormType,
} from "@blinkdisk/schemas/source";
import { Button } from "@blinkdisk/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@blinkdisk/ui/tabs";
import { SourceIconPicker } from "@desktop/components/sources/icon-picker";
import type { useCreateSourceForm } from "@desktop/hooks/forms/use-create-source-form";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { inspectSource } from "@desktop/lib/source-selection";
import {
  FileIcon,
  FolderIcon,
  PlusIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import type { Ref } from "react";

type CreateSourceGeneralProps = {
  form: ReturnType<typeof useCreateSourceForm>;
  values: ZCreateSourceFormType;
  isCreatingSource: boolean;
  isCreatingDraft: boolean;
  formElement: Ref<HTMLFormElement>;
};

export function CreateSourceGeneral({
  form,
  values,
  isCreatingSource,
  isCreatingDraft,
  formElement,
}: CreateSourceGeneralProps) {
  const { t } = useAppTranslation("folder.createDialog");
  const { vaultId } = useVaultId();
  const checking = useStore(form.store, (state) => state.isValidating);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const saving = submitting || isCreatingSource || isCreatingDraft;
  const busy = checking || saving;
  const pathType = isFileLikeSource(values.type) ? "file" : "directory";
  const submit = (action: "CREATE" | "POLICY") => {
    if (form.state.isSubmitting || busy) return;
    void settleMutation(form.handleSubmit(action));
  };

  return (
    <form
      ref={formElement}
      onSubmit={(e) => {
        e.preventDefault();
        submit("CREATE");
      }}
      className="mt-6 flex flex-col gap-5 compact:mt-4 compact:gap-4"
    >
      <Tabs
        value={pathType}
        onValueChange={(value) => {
          form.setFieldValue("type", value as SourceType);
          form.setFieldValue("path", "");
          form.resetField("name");
          form.setFieldValue("name", "", { dontUpdateMeta: true });
        }}
      >
        <TabsList
          className="grid w-full grid-cols-2"
          aria-label={t("type.label")}
        >
          <TabsTrigger value="directory" disabled={saving}>
            <FolderIcon />
            {t("type.folder")}
          </TabsTrigger>
          <TabsTrigger value="file" disabled={saving}>
            <FileIcon />
            {t("type.file")}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <form.AppField
        name="path"
        listeners={{
          onChange: ({ fieldApi }) => {
            if (!fieldApi.form.getFieldMeta("name")?.isDirty)
              fieldApi.form.setFieldValue("name", "", { dontUpdateMeta: true });
          },
        }}
        validators={{
          onChangeAsync: async ({ value, fieldApi, signal }) => {
            if (!value) return;
            const result = await inspectSource(vaultId, value);
            if (signal.aborted || fieldApi.state.value !== value) return;
            if ("error" in result)
              return {
                message: t(`folder:selection.${result.error}`),
                translated: true,
              };

            if (fieldApi.form.state.isSubmitting) {
              if (result.type !== fieldApi.form.state.values.type)
                return {
                  message: t("folder:selection.changed"),
                  translated: true,
                };
              return;
            }

            fieldApi.form.setFieldValue("type", result.type, {
              dontUpdateMeta: true,
            });
            if (!fieldApi.form.getFieldMeta("name")?.isDirty)
              fieldApi.form.setFieldValue("name", result.name, {
                dontUpdateMeta: true,
              });
          },
        }}
      >
        {(field) => (
          <field.Path
            label={{ title: t(`path.${pathType}.label`), required: true }}
            placeholder={t(`path.${pathType}.placeholder`)}
            title={t(`path.${pathType}.title`)}
            clearLabel={t("path.clear")}
            type={pathType}
            className="ph-no-capture"
            disabled={saving}
          />
        )}
      </form.AppField>
      <div className="flex items-start gap-4">
        <SourceIconPicker
          type={values.type}
          emoji={values.emoji}
          disabled={saving}
          onChange={(value) => form.setFieldValue("emoji", value)}
        />
        <form.AppField name="name">
          {(field) => (
            <field.Text
              className="ph-no-capture"
              disabled={saving}
              aria-invalid={field.state.meta.errors.length > 0}
              label={{ title: t(`name.${pathType}.label`), required: true }}
              placeholder={t(`name.${pathType}.placeholder`)}
            />
          )}
        </form.AppField>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="secondary"
          loading={isCreatingDraft}
          disabled={busy}
          onClick={() => submit("POLICY")}
        >
          <SlidersHorizontalIcon />
          {t("changePolicy")}
        </Button>
        <Button type="submit" loading={isCreatingSource} disabled={busy}>
          <PlusIcon />
          {t(`submit.${pathType}`)}
        </Button>
      </div>
    </form>
  );
}

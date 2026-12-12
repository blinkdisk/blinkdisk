import { settleMutation } from "@blinkdisk/forms/settle-mutation";
import { useStore } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Artwork } from "@desktop/components/artwork";
import { ExceedingAlert } from "@desktop/components/dialogs/create-source/exceeding-alert";
import { CreateSourceGeneral } from "@desktop/components/dialogs/create-source/general";
import { focusFormError } from "@desktop/components/policy/form-focus";
import { useCreateSourceForm } from "@desktop/hooks/forms/use-create-source-form";
import { useCreateSource } from "@desktop/hooks/mutations/core/use-create-source";
import { useCreateSourceDraftPolicy } from "@desktop/hooks/mutations/core/use-create-source-draft-policy";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useCreateSourceDialog } from "@desktop/hooks/state/use-create-source-dialog";
import { useLocalProfile } from "@desktop/hooks/use-local-profile";
import { useParams } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

export function CreateSourceDialog() {
  const { t } = useAppTranslation("folder.createDialog");
  const { data: vault } = useVault();
  const { localHostName, localUserName } = useLocalProfile();

  const { isOpen, setIsOpen, defaultValues, clearDefaultValues } =
    useCreateSourceDialog();

  const formElement = useRef<HTMLFormElement>(null);
  const { accountId, vaultId } = useParams({ strict: false });
  useEffect(() => () => setIsOpen(false), [setIsOpen, accountId, vaultId]);
  const [alertShown, setAlertShown] = useState(false);

  const onSuccess = useCallback(() => {
    setIsOpen(false);
  }, [setIsOpen]);

  const { mutateAsync: createSource, isPending: isCreatingSource } =
    useCreateSource({
      onError: (error) => {
        if (
          error &&
          typeof error === "object" &&
          "message" in error &&
          error.message === "SOURCE_TOO_LARGE"
        ) {
          setAlertShown(true);
        }
      },
      onSuccess,
    });

  const { mutateAsync: createDraft, isPending: isCreatingDraft } =
    useCreateSourceDraftPolicy({
      onSuccess,
    });

  const form = useCreateSourceForm({
    defaultValues,
    onSubmitInvalid: () => {
      setAlertShown(false);
      focusFormError(formElement.current);
    },
    onSubmit: async ({ value, meta }) => {
      if (meta === "POLICY") {
        await createDraft({
          ...value,
          hostName: localHostName,
          userName: localUserName,
        });
        return;
      }

      await createSource({ ...value, force: meta === "FORCE", size: null });
    },
  });

  const values = useStore(form.store, (state) => state.values);
  const submitting = useStore(form.store, (state) => state.isSubmitting);

  const reset = useCallback(() => {
    form.reset();
    clearDefaultValues();
    setAlertShown(false);
  }, [form, clearDefaultValues]);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen} onClosed={reset}>
      <DialogContent className="ph-no-capture ph-mask block max-w-120 compact:py-6">
        <div className="flex items-center gap-4 pr-6">
          <Artwork name="folder" className="size-14 shrink-0" />
          <DialogHeader className="gap-1.5">
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription className="ph-no-capture text-[13px] leading-5 [overflow-wrap:anywhere]">
              {vault
                ? t("destination", { vault: vault.name })
                : t("description")}
            </DialogDescription>
          </DialogHeader>
        </div>
        <CreateSourceGeneral
          form={form}
          formElement={formElement}
          values={values}
          isCreatingSource={isCreatingSource}
          isCreatingDraft={isCreatingDraft}
        />
        <ExceedingAlert
          open={alertShown}
          setOpen={setAlertShown}
          loading={isCreatingSource || submitting}
          submit={() => {
            if (!form.state.isSubmitting)
              void settleMutation(form.handleSubmit("FORCE"));
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

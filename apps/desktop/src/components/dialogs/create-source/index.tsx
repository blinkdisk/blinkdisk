import { settleMutation } from "@blinkdisk/forms/settle-mutation";
import { useStore } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Progress } from "@blinkdisk/ui/progress";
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
import { ArrowRightIcon, SkipForwardIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function CreateSourceDialog() {
  const { t } = useAppTranslation("folder.createDialog.batch");
  const dialog = useCreateSourceDialog();
  const { accountId, vaultId } = useParams({ strict: false });
  const { id, batch, waitingFor, resumeDraft, close, reset } = dialog;
  useEffect(() => reset, [reset, accountId, vaultId]);

  if (!id) return null;
  if (waitingFor && batch)
    return (
      <div className="bg-muted flex shrink-0 items-center gap-2 border-b px-6 py-2 text-sm">
        <p role="status" className="flex-1 font-medium">
          {t("remaining", { count: batch.items.length - batch.index })}
        </p>
        <Button size="sm" variant="ghost" onClick={close}>
          {t("cancel")}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => resumeDraft(waitingFor)}
        >
          {t("resume")}
          <ArrowRightIcon />
        </Button>
      </div>
    );

  return <SourceReview key={id} dialog={dialog} />;
}

function SourceReview({
  dialog,
}: {
  dialog: ReturnType<typeof useCreateSourceDialog>;
}) {
  const { t } = useAppTranslation("folder.createDialog");
  const { data: vault } = useVault();
  const { localHostName, localUserName } = useLocalProfile();

  const { isOpen, close, defaultValues, batch, advance, isCurrent, onClosed } =
    dialog;

  const formElement = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [alertShown, setAlertShown] = useState(false);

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
      isCurrent,
      navigateOnSuccess: !batch,
      onSuccess: advance,
    });

  const { mutateAsync: createDraft, isPending: isCreatingDraft } =
    useCreateSourceDraftPolicy({
      isCurrent,
      onSuccess: advance,
    });

  const form = useCreateSourceForm({
    defaultValues,
    onSubmitInvalid: () => {
      setAlertShown(false);
      focusFormError(formElement.current);
    },
    onSubmit: async ({ value, meta }) => {
      if (!isCurrent()) return;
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

  const busy = submitting || isCreatingSource || isCreatingDraft;
  const progress =
    batch &&
    t("batch.progress", {
      current: batch.index + 1,
      total: batch.items.length,
    });

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      onClosed={onClosed}
    >
      <DialogContent
        initialFocus={batch ? titleRef : undefined}
        className="block max-h-[calc(100dvh-2rem)] max-w-120 overflow-y-auto compact:py-6"
      >
        <div className="flex items-center gap-4 pr-6">
          <Artwork name="folder" className="size-14 shrink-0" />
          <DialogHeader className="gap-1.5">
            <DialogTitle ref={titleRef} tabIndex={-1} className="outline-none">
              {t("title")}
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-5 [overflow-wrap:anywhere]">
              {vault ? (
                <span className="ph-mask">
                  {t(batch ? "batch.destination" : "destination", {
                    vault: vault.name,
                  })}
                </span>
              ) : (
                t("description")
              )}
            </DialogDescription>
          </DialogHeader>
        </div>
        {batch && (
          <div className="compact:mt-3 mt-5 flex items-center gap-2">
            <div className="mr-3 min-w-0 flex-1">
              <p
                role="status"
                className="text-muted-foreground mb-1.5 text-xs font-medium tabular-nums"
              >
                {progress}
              </p>
              <Progress
                aria-label={progress}
                value={((batch.index + 1) * 100) / batch.items.length}
              />
            </div>
            {batch.index + 1 < batch.items.length && (
              <Button
                size="sm"
                variant="ghost"
                className="text-muted-foreground px-2"
                disabled={busy}
                onClick={close}
              >
                {t("batch.cancel")}
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              className="px-3"
              disabled={busy}
              onClick={() => advance()}
            >
              <SkipForwardIcon /> {t("batch.skip")}
            </Button>
          </div>
        )}
        <CreateSourceGeneral
          form={form}
          formElement={formElement}
          values={values}
          isCreatingSource={isCreatingSource}
          isCreatingDraft={isCreatingDraft}
        />
        <ExceedingAlert
          open={isOpen && alertShown}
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

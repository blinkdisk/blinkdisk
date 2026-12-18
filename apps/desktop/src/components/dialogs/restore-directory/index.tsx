import { useStore } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { cn } from "@blinkdisk/utils/class";
import { SourceCard } from "@desktop/components/sources/card";
import { useRestoreDirectoryForm } from "@desktop/hooks/forms/use-restore-directory-form";
import { useDirectoryEmpty } from "@desktop/hooks/queries/use-directory-empty";
import { useRestoreDirectoryDialog } from "@desktop/hooks/state/use-restore-directory-dialog";
import { formatBackupDate } from "@desktop/lib/backup";
import {
  AlertTriangleIcon,
  CloudDownloadIcon,
  FileArchiveIcon,
  FolderOpenIcon,
} from "lucide-react";
import { useEffect } from "react";

export function RestoreDirectoryDialog() {
  const { t } = useAppTranslation("directory.restoreDialog");
  const { isOpen, setIsOpen, options } = useRestoreDirectoryDialog();

  const selectedName =
    options?.path?.at(-1)?.name ||
    options?.source?.name ||
    options?.source?.source.path.split(/[\\/]/).filter(Boolean).at(-1);
  const folderName = selectedName || t("fallback");

  const form = useRestoreDirectoryForm({
    label: folderName,
    objectId: options?.directoryId,
    onSuccess: () => {
      setIsOpen(false);
    },
  });

  const values = useStore(form.store, (state) => state.values);
  const errors = useStore(form.store, (state) => state.errorMap);

  const directoryPath =
    values.type === "UNPACKED" ? values.directoryPath : undefined;
  const { data: isEmpty, isError: checkFailed } =
    useDirectoryEmpty(directoryPath);
  useEffect(() => {
    form.resetField("confirmed");
  }, [form, directoryPath, isEmpty, checkFailed]);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
      onClosed={() => form.reset()}
    >
      <DialogContent className="w-120">
        <DialogHeader className="pr-5">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {options?.backup && (
          <div className="bg-muted mt-5 flex min-w-0 items-center gap-3 rounded-xl px-4 py-3">
            <SourceCard
              size={2.75}
              emoji={options.path?.length ? undefined : options.source?.emoji}
            />
            <div className="min-w-0">
              <p
                className={cn(
                  "truncate font-semibold",
                  selectedName && "ph-mask",
                )}
                title={folderName}
              >
                {folderName}
              </p>
              <p className="text-muted-foreground mt-0.5 truncate text-[13px]">
                {formatBackupDate(options.backup)}
                {options.backup.description && (
                  <>
                    {" · "}
                    <span className="ph-mask">
                      {options.backup.description}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit(e);
          }}
          className="mt-5 flex min-w-0 flex-col gap-5"
        >
          <form.AppField name="type">
            {(field) => (
              <field.Tabs
                label={{ title: t("type.label"), required: true }}
                className="w-full"
                items={[
                  {
                    value: "UNPACKED",
                    label: (
                      <>
                        <FolderOpenIcon />
                        {t("type.items.UNPACKED")}
                      </>
                    ),
                  },
                  {
                    value: "ZIP",
                    label: (
                      <>
                        <FileArchiveIcon />
                        {t("type.items.ZIP")}
                      </>
                    ),
                  },
                ]}
                onValueChange={(to) => {
                  if (to === "UNPACKED") {
                    form.resetField("filePath");
                  } else {
                    form.resetField("directoryPath");
                  }
                }}
              />
            )}
          </form.AppField>
          {values.type === "UNPACKED" ? (
            <>
              <form.AppField name="directoryPath">
                {(field) => (
                  <field.Path
                    label={{ title: t("directoryPath.label"), required: true }}
                    placeholder={t("directoryPath.placeholder")}
                    title={t("directoryPath.placeholder")}
                    type="directory"
                  />
                )}
              </form.AppField>
              {checkFailed ? (
                <Alert variant="warn">
                  <AlertTriangleIcon />
                  <AlertTitle>{t("unavailable.title")}</AlertTitle>
                  <AlertDescription className="text-[13px] leading-5">
                    {t("unavailable.description")}
                  </AlertDescription>
                </Alert>
              ) : isEmpty === false ? (
                <>
                  <Alert variant="warn">
                    <AlertTriangleIcon />
                    <AlertTitle>{t("warning.title")}</AlertTitle>
                    <AlertDescription className="text-[13px] leading-5">
                      {t("warning.description")}
                    </AlertDescription>
                  </Alert>

                  <form.AppField name="confirmed">
                    {(field) => (
                      <field.Checkbox
                        label={{
                          title: t("confirmed.label"),
                          required: true,
                          errors:
                            errors.onSubmit &&
                            errors.onSubmit.code === "CONFIRMATION_REQUIRED"
                              ? [
                                  {
                                    code: "custom",
                                    message: "restore_confirmation",
                                  },
                                ]
                              : undefined,
                        }}
                      />
                    )}
                  </form.AppField>
                </>
              ) : null}
            </>
          ) : (
            <>
              <form.AppField name="filePath">
                {(field) => (
                  <field.Path
                    label={{ title: t("filePath.label"), required: true }}
                    placeholder={t("filePath.placeholder")}
                    title={t("filePath.placeholder")}
                    defaultFileName={
                      options?.backup &&
                      t("filePath.defaultFileName", {
                        directory: folderName.replace(/[<>:"/\\|?*]/g, "-"),
                        date: new Date(options.backup.startTime)
                          .toLocaleDateString()
                          .replace(/\//g, "."),
                      })
                    }
                    mode="save"
                    type="file"
                  />
                )}
              </form.AppField>
              <form.AppField name="compress">
                {(field) => (
                  <field.Switch
                    label={{
                      title: t("compress.label"),
                      description: t("compress.description"),
                    }}
                  />
                )}
              </form.AppField>
            </>
          )}
          <form.AppForm>
            <form.Submit className="mt-1 w-full">
              <CloudDownloadIcon />
              {t(values.type === "ZIP" ? "createZip" : "submit")}
            </form.Submit>
          </form.AppForm>
        </form>
      </DialogContent>
    </Dialog>
  );
}

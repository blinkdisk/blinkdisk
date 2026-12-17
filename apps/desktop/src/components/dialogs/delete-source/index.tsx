import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { isFileLikeSource } from "@blinkdisk/schemas/source";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { SourceCard } from "@desktop/components/sources/card";
import { useDeleteSource } from "@desktop/hooks/mutations/core/use-delete-source";
import { useDeleteSourceDialog } from "@desktop/hooks/state/use-delete-source-dialog";
import { useSource } from "@desktop/hooks/use-source";

export function DeleteSourceDialog() {
  const { t } = useAppTranslation("folder.deleteDialog");

  const { isOpen, setIsOpen, options } = useDeleteSourceDialog();
  const { data: source } = useSource(options?.sourceId, {
    profile: options?.profile,
  });
  const typeKey = isFileLikeSource(source?.type) ? "file" : "folder";

  const { mutateAsync, isPending } = useDeleteSource({
    onSuccess: () => {
      setIsOpen(false);
    },
    profile: options?.profile,
  });

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="ph-no-capture ph-mask w-120">
        <DialogHeader className="pr-5">
          <DialogTitle>{t(`title.${typeKey}`)}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t(`description.${typeKey}`)}
          </DialogDescription>
        </DialogHeader>
        {source ? (
          <div className="ph-no-capture bg-muted mt-4 flex min-w-0 items-center gap-3 rounded-xl px-4 py-3">
            <SourceCard type={source.type} emoji={source.emoji} size={2.75} />
            <div className="min-w-0">
              <p className="text-sm font-semibold wrap-anywhere">
                {source.name || source.source.path}
              </p>
              <p className="text-muted-foreground mt-0.5 text-[13px] wrap-anywhere">
                {source.source.userName}@{source.source.host}
                {source.name ? ` · ${source.source.path}` : null}
              </p>
            </div>
          </div>
        ) : null}
        <p className="text-muted-foreground mt-3 mb-6 text-[13px] leading-5">
          {t("alert.description")}
        </p>
        <DialogFooter>
          <Button onClick={() => setIsOpen(false)} variant="secondary">
            {t("cancel")}
          </Button>
          <Button
            loading={isPending}
            disabled={!source}
            onClick={() =>
              source &&
              mutateAsync({
                path: source.source.path,
              })
            }
            variant="destructive"
          >
            {t("continue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { useStopMount } from "@desktop/hooks/mutations/core/use-stop-mount";
import type { CoreMountItem } from "@desktop/hooks/queries/core/use-mount";
import { FolderSymlinkIcon, UnplugIcon } from "lucide-react";

export function DirectoryMount({
  mount,
  rootId,
}: {
  mount: CoreMountItem;
  rootId: string;
}) {
  const { t } = useAppTranslation("directory.table.mount");
  const { mutate: stopMount, isPending: isStopMountPending } =
    useStopMount(rootId);

  return (
    <div className="ph-no-capture ph-mask bg-muted mb-4 flex shrink-0 items-center gap-3 rounded-xl px-4 py-3">
      <FolderSymlinkIcon className="text-accent-foreground size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{t("active.title")}</p>
        <p
          className="text-muted-foreground ph-no-capture ph-mask truncate text-xs select-text"
          title={mount.path}
        >
          {mount.path}
        </p>
      </div>
      <Button
        variant="secondary"
        onClick={() => stopMount()}
        loading={isStopMountPending}
        size="sm"
      >
        <UnplugIcon />
        {t("stop.button")}
      </Button>
    </div>
  );
}

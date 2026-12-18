import { SourceCard } from "@desktop/components/sources/card";
import type { CoreBackupItem } from "@desktop/hooks/queries/core/use-backup-list";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { getBackupSourceType } from "@desktop/lib/backup";
import { getPathName } from "@desktop/lib/source";
import { CalendarClockIcon } from "lucide-react";

type BackupPreviewProps = {
  backup: CoreBackupItem;
  source: CoreSourceItem;
};

export function BackupPreview({ backup, source }: BackupPreviewProps) {
  const name = source.name || getPathName(source.source.path);
  const date = new Date(backup.startTime).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="flex min-w-0 items-center gap-3.5">
      <SourceCard
        emoji={source.emoji}
        type={getBackupSourceType(backup, source)}
        size={3.5}
      />
      <div className="min-w-0">
        <h1 className="ph-mask page-title truncate" title={source.source.path}>
          {name}
        </h1>
        <div className="text-muted-foreground mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px]">
          <CalendarClockIcon className="size-3.5 shrink-0" />
          <time
            className="max-w-full shrink-0 truncate"
            dateTime={backup.startTime}
            title={date}
          >
            {date}
          </time>
          {backup.description && (
            <span className="min-w-0 truncate" title={backup.description}>
              · <span className="ph-mask">{backup.description}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

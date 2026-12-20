import { Skeleton } from "@blinkdisk/ui/skeleton";
import { cn } from "@blinkdisk/utils/class";
import { BackupIssueBadge } from "@desktop/components/sources/backup-issue";
import { SourceCard } from "@desktop/components/sources/card";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { getPathName } from "@desktop/lib/source";
import { MonitorIcon, UserIcon } from "lucide-react";
import type { ReactNode } from "react";

type SourcePreviewProps = {
  source?: CoreSourceItem;
  size?: "default" | "lg";
  detail?: ReactNode;
};

export function SourcePreview({ source, size, detail }: SourcePreviewProps) {
  const Heading = size === "lg" ? "h1" : "h3";
  const iconSize = size === "lg" ? 3.5 : 2.875;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3.5">
      {source ? (
        <SourceCard emoji={source.emoji} type={source.type} size={iconSize} />
      ) : (
        <Skeleton
          width={`${iconSize}rem`}
          height={`${iconSize}rem`}
          className="rounded-lg"
        />
      )}
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex items-center gap-2">
          <Heading
            className={cn(
              "ph-mask min-w-0 truncate",
              size === "lg"
                ? "page-title"
                : "text-[15px] font-semibold tracking-[-0.022em]",
            )}
            title={source?.source.path}
          >
            {source ? (
              source.name || getPathName(source.source.path)
            ) : (
              <Skeleton width={100} />
            )}
          </Heading>
          <BackupIssueBadge source={source} />
        </div>
        {source ? (
          <div className="text-muted-foreground flex min-w-0 items-center gap-3 text-[13px]">
            {detail ?? (
              <>
                <span className="flex min-w-0 items-center gap-1.5">
                  <MonitorIcon className="size-3.5 shrink-0" />
                  <span className="ph-mask truncate">{source.source.host}</span>
                </span>
                <span className="flex min-w-0 items-center gap-1.5">
                  <UserIcon className="size-3.5 shrink-0" />
                  <span className="ph-mask truncate">
                    {source.source.userName}
                  </span>
                </span>
              </>
            )}
          </div>
        ) : (
          <Skeleton width={130} />
        )}
      </div>
    </div>
  );
}

import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Tooltip, TooltipContent, TooltipTrigger } from "@blinkdisk/ui/tooltip";
import { cn } from "@blinkdisk/utils/class";
import { SourceCard } from "@desktop/components/sources/card";
import type { DirectoryItem } from "@desktop/hooks/queries/core/use-directory";
import { FileSymlinkIcon } from "lucide-react";

function fileColor(extension: string) {
  switch (extension) {
    case "PDF":
    case "PPT":
    case "PPTX":
      return "text-rose-600 dark:text-rose-400";
    case "DOC":
    case "DOCX":
    case "TXT":
    case "RTF":
    case "MD":
      return "text-blue-600 dark:text-blue-400";
    case "CSV":
    case "XLS":
    case "XLSX":
      return "text-emerald-700 dark:text-emerald-400";
    case "JPG":
    case "JPEG":
    case "PNG":
    case "GIF":
    case "HEIC":
    case "WEBP":
    case "SVG":
      return "text-violet-600 dark:text-violet-400";
    case "MOV":
    case "MP4":
    case "MP3":
    case "WAV":
    case "ZIP":
    case "TAR":
    case "GZ":
      return "text-amber-700 dark:text-amber-400";
    default:
      return "text-muted-foreground";
  }
}

function FileIcon({ name }: { name: string }) {
  const dot = name.lastIndexOf(".");
  const extension = dot > 0 ? name.slice(dot + 1).toUpperCase() : "";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex size-7 shrink-0 items-end justify-center pb-1",
        fileColor(extension),
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 28 28"
        className="absolute inset-0 size-full"
        fill="currentColor"
      >
        <path
          d="M6.5 1.5h11l6 6V24a2.5 2.5 0 0 1-2.5 2.5H6.5A2.5 2.5 0 0 1 4 24V4a2.5 2.5 0 0 1 2.5-2.5Z"
          fillOpacity=".08"
          stroke="currentColor"
          strokeOpacity=".4"
          strokeLinejoin="round"
        />
        <path d="M17 1.5v4A2.5 2.5 0 0 0 19.5 8h4Z" fillOpacity=".42" />
      </svg>
      {extension ? (
        <span className="relative inline-flex min-w-6 max-w-7 items-center justify-center rounded-[3px] bg-current px-0.5 shadow-xs">
          <span className="truncate text-[8px] leading-3 font-bold tracking-tight text-white dark:text-zinc-950">
            {extension.slice(0, 4)}
          </span>
        </span>
      ) : (
        <span className="mb-1.5 h-px w-2.5 bg-current opacity-65 shadow-[0_-3px_currentColor]" />
      )}
    </span>
  );
}

export function DirectoryNameCell({ item }: { item: DirectoryItem }) {
  const { t } = useAppTranslation("directory.table");

  return (
    <div className="ph-no-capture ph-mask flex min-w-0 items-center gap-2.5">
      {item.type === "DIRECTORY" ? (
        <SourceCard size={1.75} />
      ) : (
        <FileIcon name={item.name} />
      )}
      <span className="truncate" title={item.name}>
        {item.name}
      </span>
      {item.type === "SYMLINK" && (
        <Tooltip>
          <TooltipTrigger
            className="ph-no-capture ph-mask"
            aria-label={t("symlink.tooltip")}
          >
            <FileSymlinkIcon className="text-accent-foreground size-4" />
          </TooltipTrigger>
          <TooltipContent className="ph-no-capture ph-mask">
            {t("symlink.tooltip")}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}

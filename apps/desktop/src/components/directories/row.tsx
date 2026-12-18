import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { TableCell, TableRow } from "@blinkdisk/ui/table";
import { cn } from "@blinkdisk/utils/class";
import { useStartRestore } from "@desktop/hooks/mutations/core/use-start-restore";
import type { DirectoryItem } from "@desktop/hooks/queries/core/use-directory";
import { useNavigate } from "@tanstack/react-router";
import { flexRender, type Row } from "@tanstack/react-table";
import type { VirtualItem } from "@tanstack/react-virtual";
import {
  ChevronRightIcon,
  CloudDownloadIcon,
  LoaderCircleIcon,
} from "lucide-react";

type DirectoryItemRowProps = {
  row: Row<DirectoryItem> | undefined;
  virtualRow: VirtualItem;
};

export function DirectoryItemRow({ row, virtualRow }: DirectoryItemRowProps) {
  "use no memo";

  const { t } = useAppTranslation("directory.table");
  const navigate = useNavigate({
    from: "/$accountId/$vaultId/$sourceId/$backupId/$directoryId/",
  });
  const { mutate: startRestore, isPending } = useStartRestore();

  if (!row) return null;
  const item = row.original;
  const isFolder = item.type === "DIRECTORY";
  const action = t(isFolder ? "open" : "restoreFile", { name: item.name });

  function open() {
    if (isPending || !item.objectId) return;
    if (isFolder) {
      navigate({
        to: "/$accountId/$vaultId/$sourceId/$backupId/$directoryId",
        params: { directoryId: item.objectId },
        search: (search) => ({
          ...search,
          path: [
            ...(search.path || []),
            { objectId: item.objectId, name: item.name },
          ],
        }),
      });
    } else {
      startRestore({ variant: "single", item });
    }
  }

  return (
    <TableRow
      aria-rowindex={virtualRow.index + 2}
      aria-selected={row.getIsSelected()}
      data-state={row.getIsSelected() && "selected"}
      onClick={(event) => {
        const target = event.target as Element;
        if (
          target.closest(
            "button, [role=checkbox], input, [data-slot=tooltip-trigger]",
          )
        )
          return;
        if (target.closest("[data-select-cell]")) {
          row.toggleSelected();
          return;
        }
        open();
      }}
      style={{
        transform: `translateY(${virtualRow.start}px)`,
        height: virtualRow.size,
      }}
      className="source-row group hover:bg-card-hover data-[state=selected]:bg-accent absolute flex w-full cursor-default"
    >
      {row.getVisibleCells().map((cell) => (
        <TableCell
          key={cell.id}
          data-select-cell={cell.column.id === "select" ? "" : undefined}
          style={{ width: cell.column.getSize() || undefined }}
          className={cn(
            "text-muted-foreground flex shrink-0 items-center text-[13px] tabular-nums",
            cell.column.id === "name" &&
              "text-foreground min-w-0 flex-1 text-sm font-medium",
            cell.column.id === "select" && "pl-4",
            ["mode", "uid", "gid"].includes(cell.column.id) && "ph-mask",
          )}
        >
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </TableCell>
      ))}
      <TableCell className="flex w-12 shrink-0 items-center pr-3">
        <button
          data-directory-action=""
          type="button"
          className="text-muted-foreground group-hover:text-accent-foreground hover:bg-foreground/5 focus-visible:text-accent-foreground grid size-8 shrink-0 place-items-center rounded-lg transition-colors"
          title={action}
          aria-label={action}
          disabled={isPending || !item.objectId}
          onClick={open}
        >
          {isPending ? (
            <LoaderCircleIcon className="size-4 animate-spin" />
          ) : isFolder ? (
            <ChevronRightIcon className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5" />
          ) : (
            <CloudDownloadIcon className="size-4" />
          )}
        </button>
      </TableCell>
    </TableRow>
  );
}

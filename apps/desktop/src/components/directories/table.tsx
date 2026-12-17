import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Checkbox } from "@blinkdisk/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@blinkdisk/ui/dropdown-menu";
import { Input } from "@blinkdisk/ui/input";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@blinkdisk/ui/table";
import { cn } from "@blinkdisk/utils/class";
import { Artwork } from "@desktop/components/artwork";
import { DirectoryNameCell } from "@desktop/components/directories/name";
import {
  focusDirectoryRow,
  nextDirectoryRow,
} from "@desktop/components/directories/navigation";
import { DirectoryItemRow } from "@desktop/components/directories/row";
import type { DirectoryItem } from "@desktop/hooks/queries/core/use-directory";
import { formatInt, formatSize } from "@desktop/lib/number";
import {
  type ColumnFiltersState,
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  type OnChangeFn,
  type RowSelectionState,
  type SortingState,
  useReactTable,
  type VisibilityState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  Columns3Icon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const columnHelper = createColumnHelper<DirectoryItem>();
const emptyItems: DirectoryItem[] = [];
const minimumNameWidth = 180;
const actionsWidth = 48;
const rowHeight = 48;

type DirectoryTableProps = {
  directoryId: string;
  items?: DirectoryItem[];
  selection: RowSelectionState;
  selectedIds: string[];
  onSelectionChange: OnChangeFn<RowSelectionState>;
  breadcrumb: ReactNode;
};

export function DirectoryTable({
  directoryId,
  items,
  selection,
  selectedIds,
  onSelectionChange,
  breadcrumb,
}: DirectoryTableProps) {
  "use no memo";

  const { t } = useAppTranslation("directory.table");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filters, setFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({
    mode: false,
    uid: false,
    gid: false,
  });

  const parent = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const pendingFocus = useRef<{
    index: number;
    action: boolean;
    origin: Element;
    rowId: string;
  } | null>(null);
  const isLoaded = items !== undefined;

  useEffect(() => {
    setFilters([]);
    if (isLoaded) parent.current?.scrollTo(0, 0);
  }, [directoryId, isLoaded]);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== "f" ||
        event.defaultPrevented ||
        !search.current ||
        search.current.disabled ||
        document.querySelector('[role="dialog"]')
      )
        return;
      event.preventDefault();
      search.current.focus();
      search.current.select();
    }

    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, []);

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: "select",
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(value)}
            disabled={!row.getCanSelect()}
            aria-label={t("select", { name: row.original.name })}
            className="ph-no-capture ph-mask border-muted-foreground/35"
            preventPropagation
          />
        ),
        size: 44,
        enableHiding: false,
      }),
      columnHelper.accessor("name", {
        header: t("name"),
        size: 0,
        minSize: 0,
        enableHiding: false,
        cell: (info) => <DirectoryNameCell item={info.row.original} />,
      }),
      columnHelper.accessor("stats.size", {
        id: "size",
        header: t("size"),
        cell: (info) => formatSize(info.getValue() || 0),
        size: 108,
      }),
      columnHelper.accessor("modifiedAt", {
        id: "modified",
        header: t("modified"),
        cell: (info) => (
          <time dateTime={info.getValue()} className="truncate">
            {new Date(info.getValue()).toLocaleString(undefined, {
              timeStyle: "short",
              dateStyle: "medium",
            })}
          </time>
        ),
        size: 192,
      }),
      columnHelper.accessor("meta.mode", {
        id: "mode",
        header: t("mode"),
        size: 116,
      }),
      columnHelper.accessor("meta.uid", {
        id: "uid",
        header: t("uid"),
        size: 82,
      }),
      columnHelper.accessor("meta.gid", {
        id: "gid",
        header: t("gid"),
        size: 82,
      }),
    ],
    [t],
  );

  const table = useReactTable({
    data: items ?? emptyItems,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onSortingChange: setSorting,
    onRowSelectionChange: onSelectionChange,
    onColumnFiltersChange: setFilters,
    onColumnVisibilityChange: setColumnVisibility,
    getRowId: (row) => row.id,
    state: {
      sorting,
      rowSelection: selection,
      columnFilters: filters,
      columnVisibility,
    },
  });

  const { rows, rowsById } = table.getRowModel();

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parent.current,
    estimateSize: () => rowHeight,
    overscan: 5,
  });

  const nameColumn = table.getColumn("name");
  const query = (nameColumn?.getFilterValue() as string) ?? "";
  const visibleSize = useMemo(
    () => rows.reduce((size, row) => size + row.original.stats.size, 0),
    [rows],
  );
  const selectionCount = selectedIds.length;
  const hiddenCount = useMemo(
    () =>
      query
        ? selectedIds.reduce((count, id) => count + (rowsById[id] ? 0 : 1), 0)
        : 0,
    [query, rowsById, selectedIds],
  );
  const visibleSelectedCount = selectionCount - hiddenCount;
  const virtualRows = virtualizer.getVirtualItems();

  useLayoutEffect(() => {
    const pending = pendingFocus.current;
    const container = parent.current;
    if (!pending || !container) return;
    if (
      rows[pending.index]?.id !== pending.rowId ||
      (document.activeElement !== pending.origin &&
        document.activeElement !== document.body) ||
      focusDirectoryRow(container, pending.index, pending.action)
    )
      pendingFocus.current = null;
  }, [rows, virtualRows]);

  function navigateRows(event: ReactKeyboardEvent<HTMLTableElement>) {
    if (event.defaultPrevented || event.altKey || event.shiftKey) return;
    if (event.metaKey || event.ctrlKey) {
      if (event.key.toLowerCase() === "a") {
        event.preventDefault();
        table.toggleAllRowsSelected(true);
      }
      return;
    }
    if (event.key === "Escape" && selectionCount) {
      event.preventDefault();
      onSelectionChange({});
      return;
    }

    const container = parent.current;
    if (!container) return;
    const origin = event.target as Element;
    const row = origin.closest("tr[aria-rowindex]");
    if (!row) return;
    const index = Number(row.getAttribute("aria-rowindex")) - 2;
    const headerHeight = event.currentTarget.tHead?.offsetHeight ?? 0;
    const pageSize = Math.floor(
      (container.clientHeight - headerHeight) / rowHeight,
    );
    const next = nextDirectoryRow(event.key, index, rows.length, pageSize);
    if (next === undefined) return;
    event.preventDefault();
    const action = !!origin.closest("[data-directory-action]");
    const target = rows[next];
    if (!target || focusDirectoryRow(container, next, action)) return;
    pendingFocus.current = { index: next, action, origin, rowId: target.id };
    virtualizer.scrollToIndex(next, { align: "center" });
  }

  function setQuery(value: string) {
    nameColumn?.setFilterValue(value);
    parent.current?.scrollTo({ top: 0 });
  }

  function clearSearch() {
    setQuery("");
    search.current?.focus();
  }

  return (
    <>
      <div className="mb-3.5 flex shrink-0 items-center justify-between gap-4 compact:mb-2.5">
        {breadcrumb}
        <div className="flex shrink-0 items-center gap-2">
          <div className="relative">
            <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              ref={search}
              aria-label={t("search.placeholder")}
              placeholder={t("search.placeholder")}
              className="ph-no-capture ph-mask h-9 w-55 pr-9 pl-9 md:text-[13px]"
              value={query}
              disabled={!items?.length}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") clearSearch();
              }}
            />
            {query && (
              <Button
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground absolute top-1/2 right-1.5 -translate-y-1/2"
                onClick={clearSearch}
                aria-label={t("search.clear")}
              >
                <XIcon className="size-3.5" />
              </Button>
            )}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="secondary"
                  size="icon-sm"
                  aria-label={t("columns.button")}
                  title={t("columns.button")}
                >
                  <Columns3Icon />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuGroup>
                {table
                  .getAllColumns()
                  .filter((column) => column.getCanHide())
                  .map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column.id}
                      checked={column.getIsVisible()}
                      onCheckedChange={(value) =>
                        column.toggleVisibility(value)
                      }
                    >
                      {t(column.id)}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="ph-no-capture ph-mask surface flex min-h-44 flex-1 flex-col overflow-hidden">
        {!items ? (
          <div className="space-y-4 overflow-hidden p-4">
            <Skeleton width="50%" />
            <Skeleton height={36} count={10} />
          </div>
        ) : !rows.length ? (
          <div className="m-auto flex w-full flex-col items-center overflow-y-auto p-5 text-center">
            <Artwork
              name={query ? "search" : "folder"}
              className="mb-3 size-18"
            />
            <h2 className="font-semibold">
              {t(query ? "emptySearch.title" : "empty.title")}
            </h2>
            <p className="text-muted-foreground mt-1 text-[13px]">
              {t(query ? "emptySearch.description" : "empty.description")}
            </p>
            {query && (
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={clearSearch}
              >
                {t("search.clear")}
              </Button>
            )}
          </div>
        ) : (
          <div
            ref={parent}
            className="min-h-0 flex-1 scroll-pt-10 overflow-auto"
          >
            <Table
              aria-label={t("label")}
              aria-rowcount={rows.length + 1}
              onKeyDown={navigateRows}
              className="grid"
              style={{
                minWidth:
                  table.getTotalSize() + minimumNameWidth + actionsWidth,
              }}
              containerClassName="overflow-visible"
            >
              <TableHeader className="sticky top-0 z-10 grid">
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow
                    key={headerGroup.id}
                    className="bg-muted hover:bg-muted flex w-full"
                  >
                    {headerGroup.headers.map((header) => {
                      const sort = header.column.getIsSorted();
                      const content =
                        header.id === "select" ? (
                          <Checkbox
                            checked={visibleSelectedCount === rows.length}
                            indeterminate={
                              visibleSelectedCount > 0 &&
                              visibleSelectedCount < rows.length
                            }
                            onCheckedChange={(value) =>
                              table.toggleAllRowsSelected(value)
                            }
                            aria-label={t("selectAll")}
                            className="border-muted-foreground/35 data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:before:h-0.5 data-indeterminate:before:w-2.5 data-indeterminate:before:rounded data-indeterminate:before:bg-white data-indeterminate:[&_svg]:hidden"
                          />
                        ) : (
                          flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )
                        );
                      return (
                        <TableHead
                          key={header.id}
                          aria-sort={
                            sort === "asc"
                              ? "ascending"
                              : sort === "desc"
                                ? "descending"
                                : undefined
                          }
                          style={{ width: header.getSize() || undefined }}
                          className={cn(
                            "text-muted-foreground flex shrink-0 select-none items-center text-xs",
                            !header.getSize() && "min-w-0 flex-1",
                            header.id === "select" && "pl-4",
                          )}
                        >
                          {header.column.getCanSort() ? (
                            <button
                              type="button"
                              className="hover:text-foreground inline-flex h-7 w-full items-center gap-1.5 rounded text-left transition-colors"
                              onClick={header.column.getToggleSortingHandler()}
                            >
                              {content}
                              {sort === "asc" ? (
                                <ArrowUpIcon className="text-accent-foreground size-3.5" />
                              ) : sort === "desc" ? (
                                <ArrowDownIcon className="text-accent-foreground size-3.5" />
                              ) : null}
                            </button>
                          ) : (
                            content
                          )}
                        </TableHead>
                      );
                    })}
                    <TableHead className="w-12 shrink-0">
                      <span className="sr-only">{t("actions")}</span>
                    </TableHead>
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody
                style={{ height: virtualizer.getTotalSize() }}
                className="relative grid w-full"
              >
                {virtualRows.map((virtualRow) => (
                  <DirectoryItemRow
                    key={rows[virtualRow.index]?.id}
                    row={rows[virtualRow.index]}
                    virtualRow={virtualRow}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {items && items.length > 0 && (
          <footer className="text-muted-foreground flex h-10 shrink-0 items-center justify-between border-t px-4 text-xs tabular-nums">
            <span>
              {t("count", {
                count: rows.length,
                formatted: formatInt(rows.length),
              })}
              {rows.length > 0 && ` · ${formatSize(visibleSize)}`}
            </span>
            {selectionCount > 0 && (
              <div className="flex items-center gap-3">
                <span aria-live="polite">
                  {t("selected", {
                    count: selectionCount,
                    formatted: formatInt(selectionCount),
                  })}
                  {hiddenCount > 0 &&
                    ` · ${t("hidden", { formatted: formatInt(hiddenCount) })}`}
                </span>
                <button
                  type="button"
                  className="text-accent-foreground rounded-sm font-medium hover:underline"
                  onClick={() => onSelectionChange({})}
                >
                  {t("clearSelection")}
                </button>
              </div>
            )}
          </footer>
        )}
      </div>
    </>
  );
}

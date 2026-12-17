import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@blinkdisk/ui/breadcrumb";
import { Button } from "@blinkdisk/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@blinkdisk/ui/dropdown-menu";
import { Link } from "@tanstack/react-router";
import { ArrowUpIcon, EllipsisIcon, FolderOpenIcon } from "lucide-react";

type DirectoryBreadcrumbProps = {
  rootId?: string;
  path?: { objectId: string; name: string }[];
};

export function DirectoryBreadcrumb({
  rootId,
  path = [],
}: DirectoryBreadcrumbProps) {
  const { t } = useAppTranslation("directory.table.path");
  const current = path.at(-1);
  const parent = path.at(-2);

  function location(depth: number) {
    return {
      from: "/$accountId/$vaultId/$sourceId/$backupId/$directoryId/",
      to: "/$accountId/$vaultId/$sourceId/$backupId/$directoryId",
      params: { directoryId: path[depth - 1]?.objectId ?? rootId ?? "" },
      search: (search: DirectoryBreadcrumbProps) => ({
        ...search,
        path: depth ? path.slice(0, depth) : undefined,
      }),
    } as const;
  }

  return (
    <Breadcrumb
      aria-label={t("label")}
      className="ph-no-capture ph-mask flex min-w-0 items-center gap-2"
    >
      {current && rootId ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("up")}
          title={t("up")}
          className="ph-no-capture ph-mask text-muted-foreground hover:text-foreground -ml-2"
          nativeButton={false}
          render={<Link {...location(path.length - 1)} />}
        >
          <ArrowUpIcon />
        </Button>
      ) : (
        <FolderOpenIcon
          aria-hidden="true"
          className="text-muted-foreground size-4.5 shrink-0"
        />
      )}
      <BreadcrumbList className="min-w-0 flex-nowrap whitespace-nowrap">
        <BreadcrumbItem className="shrink-0">
          {current && rootId ? (
            <BreadcrumbLink
              className="ph-no-capture ph-mask"
              render={<Link {...location(0)}>{t("root")}</Link>}
            />
          ) : (
            <BreadcrumbPage className="font-medium">{t("root")}</BreadcrumbPage>
          )}
        </BreadcrumbItem>
        {path.length > 2 && (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={t("ancestors")}
                    >
                      <EllipsisIcon />
                    </Button>
                  }
                />
                <DropdownMenuContent className="ph-no-capture ph-mask w-max max-w-80">
                  {path.slice(0, -2).map(({ objectId, name }, index) => (
                    <DropdownMenuItem
                      key={objectId}
                      render={
                        <Link
                          {...location(index + 1)}
                          className="ph-no-capture ph-mask"
                        >
                          <FolderOpenIcon />
                          <span className="truncate" title={name}>
                            {name}
                          </span>
                        </Link>
                      }
                    />
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </BreadcrumbItem>
          </>
        )}
        {parent && (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="ph-no-capture ph-mask min-w-0 max-w-32">
              <BreadcrumbLink
                className="ph-no-capture ph-mask truncate"
                title={parent.name}
                render={
                  <Link {...location(path.length - 1)}>{parent.name}</Link>
                }
              />
            </BreadcrumbItem>
          </>
        )}
        {current && (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="ph-no-capture ph-mask min-w-0">
              <BreadcrumbPage
                className="truncate font-medium"
                title={current.name}
              >
                {current.name}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

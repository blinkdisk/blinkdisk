import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Artwork } from "@desktop/components/artwork";
import { VaultRestores } from "@desktop/components/vaults/restores";
import { preserveProfileSearch } from "@desktop/lib/profile";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import type { ReactNode } from "react";

type Lookup = {
  data: unknown;
  isPending: boolean;
  isError: boolean;
  refetch: () => void;
};

type HistoryPageProps = {
  source: Lookup;
  backup?: Lookup;
  children: ReactNode;
};

export function HistoryPage({ source, backup, children }: HistoryPageProps) {
  const { t } = useAppTranslation("backup.list");
  const sourceUnavailable = !source.data && !source.isPending;
  const issue = sourceUnavailable
    ? source
    : backup && !backup.data && !backup.isPending
      ? backup
      : undefined;
  const backToHistory = !!backup && !sourceUnavailable;

  return (
    <div className="ph-no-capture ph-mask app-page flex min-h-0 flex-1 flex-col overflow-y-auto compact:py-4">
      <Link
        to={
          backToHistory
            ? "/$accountId/$vaultId/$sourceId"
            : "/$accountId/$vaultId"
        }
        from="/$accountId/$vaultId/$sourceId"
        search={preserveProfileSearch}
        className="ph-no-capture ph-mask text-muted-foreground hover:text-foreground mb-4 inline-flex w-fit items-center gap-1.5 rounded-sm text-[13px] font-medium transition-colors compact:mb-3"
      >
        <ArrowLeftIcon className="size-3.5" />
        {backToHistory ? t("history") : t("back")}
      </Link>
      {issue ? (
        <>
          <VaultRestores />
          <div className="my-auto flex flex-col items-center gap-4 py-8 text-center">
            <Artwork name="lantern" className="size-20" />
            <h1
              role="status"
              className="max-w-sm text-xl font-semibold text-balance"
            >
              {t(
                `error.${sourceUnavailable ? "source" : "backup"}${issue.isError ? "Failed" : "Missing"}`,
              )}
            </h1>
            <Button variant="secondary" onClick={() => issue.refetch()}>
              {t("error.retry")}
            </Button>
          </div>
        </>
      ) : (
        children
      )}
    </div>
  );
}

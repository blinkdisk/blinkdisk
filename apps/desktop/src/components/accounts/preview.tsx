import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Avatar, AvatarFallback } from "@blinkdisk/ui/avatar";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { Email } from "@desktop/components/accounts/email";
import { HatGlassesIcon } from "lucide-react";
import { useMemo } from "react";

type AccountPreviewProps = {
  account?: {
    name: string | null | undefined;
    email: string | null | undefined;
  } | null;
  local?: boolean;
};

export function AccountPreview({ account, local }: AccountPreviewProps) {
  const { t } = useAppTranslation("auth.account");

  const initials = useMemo(() => {
    return (account?.name || "")
      .split(" ")
      .slice(0, 2)
      .map((p) => p[0])
      .join("");
  }, [account]);

  return (
    <div className="ph-no-capture flex min-w-0 items-center gap-2.5">
      <Avatar className="size-8.5">
        <AvatarFallback className="bg-linear-to-br from-indigo-100 to-violet-200 text-[13px] font-semibold text-indigo-800 dark:from-indigo-900 dark:to-violet-900 dark:text-indigo-100">
          {local ? (
            <HatGlassesIcon className="size-4" />
          ) : initials ? (
            initials
          ) : (
            ""
          )}
        </AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 gap-0.5 text-left leading-tight">
        <span className="truncate text-[13px] font-semibold">
          {local ? (
            t("local.name")
          ) : account?.name ? (
            account.name
          ) : (
            <Skeleton width={130} />
          )}
        </span>
        {local ? (
          <span className="text-muted-foreground truncate text-xs">
            {t("local.description")}
          </span>
        ) : account?.email ? (
          <Email
            email={account.email}
            className="text-muted-foreground truncate text-xs"
          />
        ) : (
          <span className="text-muted-foreground truncate text-xs">
            <Skeleton width={100} />
          </span>
        )}
      </div>
    </div>
  );
}

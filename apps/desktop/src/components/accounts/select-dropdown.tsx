import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@blinkdisk/ui/dropdown-menu";
import { AccountPreview } from "@desktop/components/accounts/preview";
import { useAccountList } from "@desktop/hooks/queries/use-account-list";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useAuth } from "@desktop/hooks/use-auth";
import { CheckIcon, UserPlusIcon } from "lucide-react";
import type { ReactElement } from "react";
import { toast } from "sonner";

export type AccountSelectDropdownProps = {
  children: ReactElement;
};

export function AccountSelectDropdown({
  children,
}: AccountSelectDropdownProps) {
  const { t } = useAppTranslation("sidebar");

  const { accountId } = useAccountId();
  const { addAccount, selectAccount } = useAuth();
  const { accounts } = useAccountList();

  async function switchTo(id: string) {
    if (accountId === id) return;
    try {
      await selectAccount(id);
    } catch {
      toast.error(t("settings:account.switchError"));
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={children} />
      <DropdownMenuContent
        className="ph-no-capture w-64 rounded-xl"
        side="top"
        align="start"
        sideOffset={4}
      >
        <DropdownMenuGroup>
          <DropdownMenuItem
            variant="neutral"
            className="gap-3 px-2.5 py-2"
            aria-current={accountId === LOCAL_ACCOUNT_ID}
            onClick={() => switchTo(LOCAL_ACCOUNT_ID)}
          >
            <AccountPreview local />
            {accountId === LOCAL_ACCOUNT_ID && (
              <CheckIcon className="ml-auto text-accent-foreground" />
            )}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        {accounts.length ? <DropdownMenuSeparator /> : null}
        <DropdownMenuGroup>
          {accounts.map((account) => (
            <DropdownMenuItem
              variant="neutral"
              className="gap-3 px-2.5 py-2"
              aria-current={account.id === accountId}
              key={account.id}
              onClick={() => switchTo(account.id)}
            >
              <AccountPreview account={account} />
              {account.id === accountId && (
                <CheckIcon className="ml-auto text-accent-foreground" />
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={addAccount}>
          <UserPlusIcon />
          {t("accountListMenu.addAccount")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Checkbox } from "@blinkdisk/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { AccountPreview } from "@desktop/components/accounts/preview";
import { Artwork } from "@desktop/components/artwork";
import { VaultPreview } from "@desktop/components/vaults/preview";
import { useMoveVaults } from "@desktop/hooks/mutations/use-move-vaults";
import { useAccountList } from "@desktop/hooks/queries/use-account-list";
import { useMoveVaultsDialog } from "@desktop/hooks/state/use-move-vaults-dialog";
import { useSelectAccountDialog } from "@desktop/hooks/state/use-select-account-dialog";
import { useReactivity } from "@desktop/hooks/use-reactivity";
import { getVaultCollection } from "@desktop/lib/db";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRightIcon, UserRoundIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export function MoveVaultsDialog() {
  const navigate = useNavigate({ from: "/$accountId" });
  const { t } = useAppTranslation("vault.moveDialog");
  const { isOpen, setIsOpen, options } = useMoveVaultsDialog();
  const { openSelectAccountDialog } = useSelectAccountDialog();
  const { accounts } = useAccountList();
  const titleRef = useRef<HTMLHeadingElement>(null);

  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);

  const { mutate, isPending } = useMoveVaults({
    onSuccess: ({ vaultIds, toAccountId }) => {
      setIsOpen(false);
      const vaultId = vaultIds.at(-1);
      if (vaultId) {
        void navigate({
          to: "/$accountId/$vaultId",
          params: { accountId: toAccountId, vaultId },
        }).catch(showErrorToast);
      }
    },
  });

  const localVaults =
    useReactivity(
      () =>
        getVaultCollection(LOCAL_ACCOUNT_ID).find({ status: "ACTIVE" }).fetch(),
      [],
    ) ?? [];

  const activeIds = useMemo(
    () => new Set(localVaults.map((vault) => vault.id)),
    [localVaults],
  );
  const checkedIds =
    selection ?? (options?.allVaults ? activeIds : new Set(options?.vaultIds));

  // Snapshot "all" on open so a refresh cannot select newly added vaults.
  useEffect(() => {
    if (isOpen && options?.allVaults && !selection && activeIds.size)
      setSelection(activeIds);
  }, [isOpen, options, selection, activeIds]);

  const toAccount = accounts.find(
    (account) => account.id === (accountId ?? options?.toAccountId),
  );
  const selectedIds = Array.from(checkedIds).filter((id) => activeIds.has(id));

  function toggleVault(vaultId: string, checked: boolean) {
    setSelection((selected) => {
      const next = new Set(selected ?? checkedIds);
      if (checked) next.add(vaultId);
      else next.delete(vaultId);
      return next;
    });
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!isPending) setIsOpen(open);
      }}
      onClosed={() => {
        setSelection(null);
        setAccountId(null);
      }}
    >
      <DialogContent
        initialFocus={titleRef}
        showCloseButton={!isPending}
        className="ph-no-capture flex w-136 flex-col gap-5 p-7 compact:gap-3.5 compact:py-5"
      >
        <DialogHeader className="shrink-0 flex-row items-center gap-3 pr-7">
          <Artwork name="suitcase" className="-ml-1 size-16 compact:size-14" />
          <div className="grid gap-1">
            <DialogTitle
              ref={titleRef}
              tabIndex={-1}
              className="text-[22px] outline-none"
            >
              {t("title")}
            </DialogTitle>
            <DialogDescription className="text-pretty leading-5">
              {t("description")}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="bg-muted grid shrink-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-3 rounded-xl p-4 compact:gap-y-2 compact:py-3">
          <span className="text-muted-foreground text-[13px] font-medium">
            {t("from")}
          </span>
          <AccountPreview local />
          <span className="text-muted-foreground text-[13px] font-medium">
            {t("to")}
          </span>
          <div className="flex min-w-0 items-center gap-2">
            {toAccount && (
              <div className="min-w-0 flex-1">
                <AccountPreview account={toAccount} />
              </div>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={isPending}
              onClick={() =>
                openSelectAccountDialog({ onSelect: setAccountId })
              }
            >
              {!toAccount && <UserRoundIcon />}
              {t(toAccount ? "changeAccount" : "selectAccount")}
            </Button>
          </div>
        </div>

        <fieldset
          className="flex min-h-0 min-w-0 flex-col"
          disabled={isPending}
        >
          <legend className="mb-2 w-full text-sm font-medium">
            <span className="flex items-center justify-between gap-3">
              {t("vaults")}
              {!!localVaults.length && (
                <span
                  aria-live="polite"
                  className="text-muted-foreground text-[13px] tabular-nums"
                >
                  {t("selected", {
                    count: selectedIds.length,
                    total: localVaults.length,
                  })}
                </span>
              )}
            </span>
          </legend>
          <div className="min-h-14 max-h-64 divide-y overflow-y-auto rounded-xl border compact:max-h-[clamp(7.5rem,calc(100dvh-23rem),14rem)]">
            {localVaults.map((vault) => (
              <label
                key={vault.id}
                htmlFor={`vault-${vault.id}`}
                className="hover:bg-muted has-data-checked:bg-accent/50 flex items-center gap-3 px-3 py-2.5 transition-colors"
              >
                <div
                  className="min-w-0 flex-1 [&_.grid]:min-w-0"
                  title={vault.name}
                >
                  <VaultPreview vault={vault} />
                </div>
                <Checkbox
                  id={`vault-${vault.id}`}
                  checked={checkedIds.has(vault.id)}
                  onCheckedChange={(checked) =>
                    toggleVault(vault.id, !!checked)
                  }
                  disabled={isPending}
                  className="size-4.5"
                />
              </label>
            ))}
            {!localVaults.length && (
              <p className="text-muted-foreground p-4 text-center text-[13px]">
                {t("empty")}
              </p>
            )}
          </div>
        </fieldset>

        <DialogFooter className="shrink-0">
          <Button
            variant="secondary"
            disabled={isPending}
            onClick={() => setIsOpen(false)}
          >
            {t("cancel")}
          </Button>
          <Button
            disabled={!selectedIds.length || !toAccount}
            onClick={() => {
              if (toAccount && selectedIds.length)
                mutate({ vaultIds: selectedIds, toAccountId: toAccount.id });
            }}
            loading={isPending}
          >
            {t("submit", { count: selectedIds.length })}
            <ArrowRightIcon />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

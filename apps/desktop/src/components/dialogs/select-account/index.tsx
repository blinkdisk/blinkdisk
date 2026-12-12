import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@blinkdisk/ui/radio-group";
import { AccountPreview } from "@desktop/components/accounts/preview";
import { Artwork } from "@desktop/components/artwork";
import { useAccountList } from "@desktop/hooks/queries/use-account-list";
import { useSelectAccountDialog } from "@desktop/hooks/state/use-select-account-dialog";
import { ArrowRightIcon } from "lucide-react";
import { useRef, useState } from "react";

export function SelectAccountDialog() {
  const { t } = useAppTranslation("auth.account.selectDialog");
  const { isOpen, setIsOpen, options } = useSelectAccountDialog();
  const { accounts } = useAccountList();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [accountId, setAccountId] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const allAccounts = [
    ...(options?.showLocal
      ? [{ id: LOCAL_ACCOUNT_ID, local: true as const }]
      : []),
    ...accounts.map((account) => ({
      id: account.id,
      local: false as const,
      account,
    })),
  ];
  const selected = allAccounts.find((entry) => entry.id === accountId);

  async function handleSelect() {
    if (!selected || !options?.onSelect || pending) return;

    setFailed(false);
    setPending(true);
    try {
      await options.onSelect(selected.id);
      setIsOpen(false);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!pending) setIsOpen(open);
      }}
      onClosed={() => {
        setAccountId("");
        setFailed(false);
      }}
    >
      <DialogContent
        initialFocus={titleRef}
        showCloseButton={!pending}
        className="ph-no-capture flex w-116 flex-col gap-5 p-7 compact:gap-4 compact:py-5"
      >
        <DialogHeader className="shrink-0 flex-row items-center gap-3 pr-7">
          <Artwork name="key" className="-ml-1 size-13" />
          <div className="grid gap-1">
            <DialogTitle
              ref={titleRef}
              tabIndex={-1}
              className="text-[22px] outline-none"
            >
              {t(allAccounts.length ? "title" : "empty.title")}
            </DialogTitle>
            <DialogDescription className="text-pretty leading-5">
              {t(
                !allAccounts.length
                  ? "empty.description"
                  : options?.showLocal
                    ? "withGuest"
                    : "description",
              )}
            </DialogDescription>
          </div>
        </DialogHeader>

        {!!allAccounts.length && (
          <RadioGroup
            aria-label={t("title")}
            className="-my-1 min-h-0 max-h-80 gap-2 overflow-y-auto py-1"
            value={selected?.id ?? ""}
            onValueChange={(id) => {
              setFailed(false);
              setAccountId(id);
            }}
            disabled={pending}
          >
            {allAccounts.map((entry) => (
              <label
                key={entry.id}
                htmlFor={`account-${entry.id}`}
                className="hover:bg-muted has-data-checked:bg-accent/65 has-data-checked:border-primary/45 flex min-w-0 items-center gap-3 rounded-xl border p-3 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <AccountPreview
                    account={entry.local ? undefined : entry.account}
                    local={entry.local}
                  />
                </div>
                <RadioGroupItem
                  value={entry.id}
                  id={`account-${entry.id}`}
                  className="size-4.5"
                />
              </label>
            ))}
          </RadioGroup>
        )}
        {failed && (
          <p role="alert" className="text-destructive text-[13px]">
            {t("failed")}
          </p>
        )}
        <DialogFooter className="shrink-0">
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => setIsOpen(false)}
          >
            {t(allAccounts.length ? "cancel" : "close")}
          </Button>
          {!!allAccounts.length && (
            <Button
              onClick={handleSelect}
              disabled={!selected}
              loading={pending}
            >
              {t("select")}
              <ArrowRightIcon />
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

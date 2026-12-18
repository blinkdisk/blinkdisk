import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Loader } from "@blinkdisk/ui/loader";
import { AccountPreview } from "@desktop/components/accounts/preview";
import {
  CreateVaultProviders,
  type CreateVaultProvidersProps,
} from "@desktop/components/dialogs/create-vault/providers";
import { CloudBlinkIcon } from "@desktop/components/icons/providers/cloudblink";
import { useAccountList } from "@desktop/hooks/queries/use-account-list";
import { useVaultList } from "@desktop/hooks/queries/use-vault-list";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import { useCreateVaultDialog } from "@desktop/hooks/state/use-create-vault-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useAuth } from "@desktop/hooks/use-auth";
import { useEmailVisibility } from "@desktop/hooks/use-email-visibility";
import { getVaultCollection } from "@desktop/lib/db";
import { syncAccount } from "@desktop/lib/sync-account";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  ArrowRightLeftIcon,
  ArrowUpRightIcon,
  ChevronRightIcon,
  PlusIcon,
  RefreshCwIcon,
  VaultIcon,
} from "lucide-react";
import type { Ref } from "react";
import { toast } from "sonner";

type ImportVaultProvidersProps = {
  step: "PROVIDER" | "CLOUD_ACCOUNTS" | "CLOUD_VAULTS" | "CLOUD_CONNECT";
  titleRef: Ref<HTMLHeadingElement>;
  selectProvider: CreateVaultProvidersProps["selectProvider"];
  onOpenVault: (vaultId: string) => Promise<void>;
};

export function ImportVaultProviders({
  step,
  titleRef,
  selectProvider,
  onOpenVault,
}: ImportVaultProvidersProps) {
  const { t, language } = useAppTranslation(
    "vault.createDialog.import.cloudBlink",
  );
  const { accountId, isOnlineAccount } = useAccountId();
  const { accounts } = useAccountList();
  const { isEmailVisible } = useEmailVisibility();
  const { openAuthDialog } = useAuthDialog();
  const { setOptions } = useCreateVaultDialog();
  const { data: vaults } = useVaultList();
  const current = accounts.find((account) => account.id === accountId);
  const identity = (isEmailVisible && current?.email) || current?.name;
  const account = identity || t("current");
  const cloudVaults =
    vaults?.filter(
      (vault) => resolveStorageProviderType(vault.provider) === "CLOUDBLINK",
    ) ?? [];

  const sync = useQuery({
    queryKey: [accountId, "cloudblink-import"],
    enabled:
      !!isOnlineAccount && (step === "PROVIDER" || step === "CLOUD_VAULTS"),
    networkMode: "always",
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      if (!accountId) throw new Error("Missing account");
      await getVaultCollection(accountId).isReady();
      await syncAccount(accountId);
      return true;
    },
  });
  const checking = sync.isPending || sync.isFetching;
  const chooseAccount = () => setOptions({ step: "CLOUD_ACCOUNTS" });
  const viewVaults = () => setOptions({ step: "CLOUD_VAULTS" });
  const signIn = () => openAuthDialog("login", "cloudblink-import");

  function accountDescription(
    key: "checking" | "failed" | "empty" | "linked" | "openHint",
    count?: number,
  ) {
    const text = t(key, { account, count });
    return identity ? <span className="ph-mask">{text}</span> : text;
  }

  function cloudOption(): CreateVaultProvidersProps["cloudBlink"] {
    if (!isOnlineAccount)
      return accounts.length
        ? {
            description: t("guest"),
            label: t("choose"),
            onSelect: chooseAccount,
          }
        : {
            description: t("signInHint"),
            label: t("signIn"),
            onSelect: signIn,
          };
    if (checking)
      return {
        description: accountDescription("checking"),
        label: t("syncing"),
      };
    if (sync.isError)
      return {
        description: accountDescription("failed"),
        label: t("retry"),
        onSelect: () => {
          viewVaults();
          void sync.refetch();
        },
      };
    if (!cloudVaults.length)
      return {
        description: accountDescription("empty"),
        label: t("switch"),
        onSelect: chooseAccount,
      };
    return {
      description: accountDescription("linked", cloudVaults.length),
      label: t("view"),
      onSelect: viewVaults,
    };
  }

  if (step === "PROVIDER")
    return (
      <CreateVaultProviders
        selectProvider={selectProvider}
        cloudBlink={cloudOption()}
      />
    );

  const connecting = step === "CLOUD_CONNECT";
  const choosing = step === "CLOUD_ACCOUNTS";
  const showVaults = !checking && !sync.isError && !!cloudVaults.length;

  function description() {
    if (connecting) return t("connecting");
    if (choosing) return t("chooseHint");
    if (checking) return accountDescription("checking");
    if (sync.isError) return accountDescription("failed");
    if (!cloudVaults.length) return accountDescription("empty");
    return identity ? accountDescription("openHint") : t("open");
  }

  return (
    <>
      <DialogHeader className="shrink-0 pr-7">
        <div className="flex items-center gap-2.5">
          {!connecting && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="-my-1 -ml-2.5"
              aria-label={t("vault:createDialog.back")}
              onClick={() => setOptions({ step: "PROVIDER" })}
            >
              <ArrowLeftIcon />
            </Button>
          )}
          <span aria-hidden="true">
            <CloudBlinkIcon className="size-8" />
          </span>
          <DialogTitle
            ref={titleRef}
            tabIndex={-1}
            className="text-[22px] outline-none"
          >
            {choosing ? t("chooseTitle") : t("title")}
          </DialogTitle>
        </div>
        <DialogDescription
          aria-live="polite"
          className="flex items-center gap-2 [overflow-wrap:anywhere]"
        >
          {!choosing && (checking || connecting) && (
            <Loader small className="shrink-0" />
          )}
          {description()}
        </DialogDescription>
      </DialogHeader>
      {choosing && <ImportAccounts onSignIn={signIn} />}
      {step === "CLOUD_VAULTS" && showVaults && (
        <div className="-m-1 grid max-h-80 gap-2 overflow-y-auto p-1">
          {cloudVaults.map(({ id, name, createdAt }) => (
            <button
              key={id}
              type="button"
              className="bg-card hover:bg-muted flex min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition-colors"
              onClick={() => onOpenVault(id)}
            >
              <span
                className="bg-secondary grid size-9 shrink-0 place-items-center rounded-[10px] border"
                aria-hidden="true"
              >
                <VaultIcon className="size-5" />
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="ph-mask truncate font-medium">{name}</span>
                <span className="text-muted-foreground text-xs">
                  {t("created", {
                    date: new Date(createdAt).toLocaleDateString(language, {
                      dateStyle: "medium",
                    }),
                  })}
                </span>
              </span>
              <ChevronRightIcon className="text-muted-foreground size-4" />
            </button>
          ))}
        </div>
      )}
      {step === "CLOUD_VAULTS" && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-t pt-4">
          {showVaults && (
            <span className="text-muted-foreground text-[13px]">
              {t("different")}
            </span>
          )}
          <Button
            variant={showVaults || sync.isError ? "ghost" : "secondary"}
            size="sm"
            onClick={chooseAccount}
          >
            <ArrowRightLeftIcon />
            {t("switch")}
          </Button>
          {!checking && sync.isError && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => sync.refetch()}
            >
              <RefreshCwIcon />
              {t("retry")}
            </Button>
          )}
        </div>
      )}
    </>
  );
}

function ImportAccounts({ onSignIn }: { onSignIn: () => void }) {
  const { t } = useAppTranslation("vault.createDialog.import.cloudBlink");
  const { accountId } = useAccountId();
  const { accounts } = useAccountList();
  const { selectAccount } = useAuth();
  const others = accounts.filter((account) => account.id !== accountId);
  return (
    <div className="-m-1 grid max-h-88 gap-2 overflow-y-auto p-1">
      {others.map((account) => (
        <button
          key={account.id}
          type="button"
          className="bg-card hover:bg-muted flex min-w-0 items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors"
          onClick={async () => {
            try {
              await selectAccount(account.id, { importCloudBlink: true });
            } catch {
              toast.error(t("settings:account.switchError"));
            }
          }}
        >
          <AccountPreview account={account} />
          <ChevronRightIcon className="text-muted-foreground size-4 shrink-0" />
        </button>
      ))}
      <button
        type="button"
        className="hover:bg-muted flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors"
        onClick={onSignIn}
      >
        <span className="bg-muted grid size-8.5 place-items-center rounded-[10px]">
          <PlusIcon className="size-4" />
        </span>
        <span className="grid flex-1 gap-0.5">
          <span className="text-[13px] font-semibold">{t("another")}</span>
          <span className="text-muted-foreground text-xs">{t("browser")}</span>
        </span>
        <ArrowUpRightIcon className="text-muted-foreground size-4" />
      </button>
    </div>
  );
}

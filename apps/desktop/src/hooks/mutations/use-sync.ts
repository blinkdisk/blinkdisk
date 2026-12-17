import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { getErrorCode } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { syncAccount } from "@desktop/lib/sync-account";
import { telemetryErrorCode } from "@desktop/lib/telemetry-error";
import { useMutation } from "@tanstack/react-query";
import { usePostHog } from "posthog-js/react";
import { toast } from "sonner";

export function useSync() {
  const { t } = useAppTranslation("vault.syncedToast");
  const { accountId } = useAccountId();
  const posthog = usePostHog();

  return useMutation({
    mutationKey: ["sync"],
    mutationFn: async () => {
      if (!accountId) return;
      await syncAccount(accountId);
    },
    onError: (error) => {
      const code = telemetryErrorCode(getErrorCode(error));
      posthog.capture("account_sync_failed", {
        source: "manual",
        reason: code,
      });
      showErrorToast({
        code: code === "UNKNOWN" ? "ACCOUNT_SYNC_FAILED" : code,
      });
    },
    onSuccess: () => {
      toast.success(t("title"), {
        description: t("description"),
      });
    },
  });
}

import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { getErrorCode } from "@blinkdisk/utils/error";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { syncAccount } from "@desktop/lib/sync-account";
import { telemetryErrorCode } from "@desktop/lib/telemetry-error";
import { usePostHog } from "posthog-js/react";
import { useEffect } from "react";

export function useSyncListener() {
  const { accountId } = useAccountId();
  const posthog = usePostHog();

  useEffect(() => {
    if (!accountId || accountId === LOCAL_ACCOUNT_ID) return;
    void syncAccount(accountId).catch((error: unknown) => {
      posthog.capture("account_sync_failed", {
        source: "background",
        reason: telemetryErrorCode(getErrorCode(error)),
      });
    });
  }, [accountId, posthog]);
}

import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import bell from "@desktop/assets/notification-bell.webp";
import { SettingsRow } from "@desktop/components/settings";
import { usePlatform } from "@desktop/hooks/queries/use-platform";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRightIcon } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

export const notificationSettingsKey = ["app", "backupNotifications"] as const;
const permissionKey = ["app", "notificationPermission"] as const;

export function useNotificationSettings() {
  return useQuery({
    queryKey: notificationSettingsKey,
    queryFn: () => window.electron.backupNotifications.get(),
    networkMode: "always",
    retry: false,
  });
}

type Props = { onDismiss?: () => Promise<void> };

export function NotificationAccess({ onDismiss }: Props) {
  const { data: platform } = usePlatform();
  if (platform !== "macos") return null;
  return <MacNotificationAccess onDismiss={onDismiss} />;
}

function MacNotificationAccess({ onDismiss }: Props) {
  const { t } = useAppTranslation("settings.account.backupNotifications");
  const client = useQueryClient();
  const bridge = window.electron.backupNotifications;
  const { data: settings } = useNotificationSettings();
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: permissionKey,
    queryFn: () => bridge.permission(),
    networkMode: "always",
    retry: false,
    refetchOnWindowFocus: false,
  });
  const request = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: () => bridge.requestPermission(),
    onSuccess: async (status) => {
      await client.cancelQueries({ queryKey: permissionKey });
      client.setQueryData(permissionKey, status);
      if (status === "authorized") toast.success(t("permission.granted"));
      else if (status === "denied") toast.info(t("permission.settingsError"));
      else toast.error(t("permission.requestError"));
    },
    onError: () => toast.error(t("permission.requestError")),
  });
  const dismiss = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async () => onDismiss?.(),
    onSuccess: () => toast.info(t("permission.later")),
    onError: () => toast.error(t("saveError")),
  });

  // Returning from System Settings doesn't always change document visibility.
  useEffect(() => {
    if (request.isPending) return;
    const refresh = () => void refetch();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refetch, request.isPending]);

  if (data === "authorized" && !isError) return null;
  if (isError || data === "unavailable") {
    return onDismiss ? null : (
      <SettingsRow
        title={t("permission.unavailable")}
        description={t("permission.unavailableDescription")}
      >
        <Button
          size="sm"
          variant="secondary"
          loading={isFetching}
          onClick={() => refetch()}
        >
          {t("retry")}
        </Button>
      </SettingsRow>
    );
  }
  if (data === "denied") {
    return onDismiss ? null : (
      <SettingsRow
        title={t("permission.blocked")}
        description={t("permission.blockedDescription")}
      >
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            bridge
              .openSettings()
              .catch(() => toast.error(t("permission.settingsError")))
          }
        >
          {t("permission.settings")}
          <ArrowUpRightIcon />
        </Button>
      </SettingsRow>
    );
  }
  if (data !== "notDetermined" || (!settings?.failed && !settings?.partial))
    return null;

  return (
    <div className={onDismiss ? "surface" : "border-b"}>
      <div className="flex items-center gap-4 px-5 py-4 compact:px-4 compact:py-3">
        <img
          src={bell}
          alt=""
          draggable={false}
          className="size-12 shrink-0 object-contain"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {t(
              settings.failed ? "permission.title" : "permission.partialTitle",
            )}
          </p>
          <p className="text-muted-foreground mt-1 max-w-md text-[13px] leading-5">
            {t("permission.description")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onDismiss && (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => dismiss.mutate()}
              disabled={request.isPending}
              loading={dismiss.isPending}
            >
              {t("permission.dismiss")}
            </Button>
          )}
          <Button
            size="sm"
            variant={onDismiss ? "secondary" : "default"}
            loading={request.isPending}
            disabled={dismiss.isPending}
            onClick={() => request.mutate()}
          >
            {t("permission.allow")}
          </Button>
        </div>
      </div>
    </div>
  );
}

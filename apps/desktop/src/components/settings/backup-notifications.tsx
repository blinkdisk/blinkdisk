import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { Switch } from "@blinkdisk/ui/switch";
import {
  SettingsGroup,
  SettingsPanel,
  SettingsRow,
} from "@desktop/components/settings";
import {
  NotificationAccess,
  notificationSettingsKey,
  useNotificationSettings,
} from "@desktop/components/settings/notification-access";
import { useMutation, useQueryClient } from "@tanstack/react-query";

const options = ["failed", "partial", "reminders"] as const;
type Option = (typeof options)[number];

export function BackupNotifications() {
  const { t } = useAppTranslation("settings.account.backupNotifications");
  const client = useQueryClient();
  const settings = useNotificationSettings();
  const update = useMutation({
    mutationFn: ({ key, enabled }: { key: Option; enabled: boolean }) =>
      window.electron.backupNotifications.set(key, enabled),
    networkMode: "always",
    retry: false,
    onSuccess: async (saved) => {
      await client.cancelQueries({
        queryKey: notificationSettingsKey,
        exact: true,
      });
      client.setQueryData(notificationSettingsKey, saved);
    },
    onError: () =>
      client.invalidateQueries({ queryKey: notificationSettingsKey }),
  });
  const saved = settings.data;
  const muted = saved?.failed === false;

  return (
    <SettingsGroup title={t("title")}>
      <SettingsPanel>
        {saved && <NotificationAccess />}
        {settings.isError ? (
          <SettingsRow title={t("readError")}>
            <Button
              variant="secondary"
              size="sm"
              loading={settings.isFetching}
              onClick={() => settings.refetch()}
            >
              {t("retry")}
            </Button>
          </SettingsRow>
        ) : (
          options.map((key) => (
            <SettingsRow
              key={key}
              title={t(`${key}.label`)}
              description={t(
                key === "reminders" && muted
                  ? "reminders.muted"
                  : key === "reminders" && saved?.reminders === false
                    ? "reminders.once"
                    : `${key}.description`,
              )}
            >
              {!saved ? (
                <Skeleton width={40} height={22} borderRadius={12} />
              ) : (
                <Switch
                  checked={key === "reminders" && muted ? false : saved[key]}
                  disabled={update.isPending || (key === "reminders" && muted)}
                  aria-label={t(`${key}.label`)}
                  onCheckedChange={(enabled) => update.mutate({ key, enabled })}
                />
              )}
            </SettingsRow>
          ))
        )}
      </SettingsPanel>
      {update.isError && !settings.isError && (
        <p role="alert" className="text-destructive text-[13px]">
          {t("saveError")}
        </p>
      )}
    </SettingsGroup>
  );
}

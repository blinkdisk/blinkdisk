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
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { Switch } from "@blinkdisk/ui/switch";
import startupArt from "@desktop/assets/start-at-login.webp";
import { SettingsRow } from "@desktop/components/settings";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PanelsTopLeftIcon } from "lucide-react";
import { useRef, useState } from "react";

const startupKey = ["app", "startAtLogin"] as const;

export function StartupPreference() {
  const { t } = useAppTranslation("settings.account.preferences.startup");
  const [confirming, setConfirming] = useState(false);
  const keepStartup = useRef<HTMLButtonElement>(null);
  const client = useQueryClient();
  const startup = useQuery({
    queryKey: startupKey,
    queryFn: () => window.electron.app.getStartAtLogin(),
    networkMode: "always",
    refetchOnWindowFocus: "always",
    retry: false,
  });
  const update = useMutation({
    mutationFn: (enabled: boolean) =>
      window.electron.app.setStartAtLogin(enabled),
    networkMode: "always",
    retry: false,
    onSuccess: async (enabled) => {
      await client.cancelQueries({ queryKey: startupKey, exact: true });
      client.setQueryData(startupKey, enabled);
      setConfirming(false);
    },
    onError: () => client.invalidateQueries({ queryKey: startupKey }),
  });

  function cancel() {
    if (update.isPending) return;
    setConfirming(false);
    update.reset();
  }

  return (
    <SettingsRow
      title={t("label")}
      description={t(
        startup.isError
          ? "readError"
          : startup.data === false
            ? "disabled"
            : "description",
      )}
    >
      {startup.isError ? (
        <Button
          variant="secondary"
          loading={startup.isFetching}
          size="sm"
          onClick={() => startup.refetch()}
        >
          {t("retry")}
        </Button>
      ) : startup.isPending ? (
        <Skeleton width={40} height={22} borderRadius={12} />
      ) : (
        <div className="flex items-center gap-3">
          {update.isError && !confirming && (
            <p role="alert" className="text-destructive text-[13px]">
              {t("saveError")}
            </p>
          )}
          <Switch
            checked={startup.data}
            disabled={update.isPending}
            aria-label={t("label")}
            onCheckedChange={(enabled) => {
              if (enabled) update.mutate(true);
              else setConfirming(true);
            }}
          />
        </div>
      )}
      <Dialog
        open={confirming}
        onOpenChange={(open) => {
          if (!open) cancel();
        }}
      >
        <DialogContent
          className="w-116 gap-5 p-7 compact:gap-4 compact:p-6"
          initialFocus={keepStartup}
          showCloseButton={!update.isPending}
        >
          <DialogHeader className="items-center text-center">
            <img
              src={startupArt}
              alt=""
              className="-mt-4 -mb-1 size-32 compact:size-24"
            />
            <DialogTitle className="text-[22px] tracking-tight">
              {t("dialog.title")}
            </DialogTitle>
            <DialogDescription className="max-w-[22rem] text-balance leading-relaxed">
              {t("dialog.description")}
            </DialogDescription>
          </DialogHeader>
          <div className="bg-muted flex items-start gap-3 rounded-xl px-4 py-3">
            <PanelsTopLeftIcon
              className="text-muted-foreground mt-0.5 size-4.5 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-medium">{t("dialog.tipTitle")}</p>
              <p className="text-muted-foreground mt-1 text-[13px] leading-5">
                {t("dialog.tip")}
              </p>
            </div>
          </div>
          {update.isError && (
            <p role="alert" className="text-destructive text-center text-sm">
              {t("saveError")}
            </p>
          )}
          <DialogFooter>
            <Button
              className="flex-1"
              variant="secondary"
              loading={update.isPending}
              onClick={() => update.mutate(false)}
            >
              {t("dialog.confirm")}
            </Button>
            <Button
              className="flex-1"
              ref={keepStartup}
              disabled={update.isPending}
              onClick={cancel}
            >
              {t("dialog.cancel")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsRow>
  );
}

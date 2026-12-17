import { FormDisabledContext } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Loader } from "@blinkdisk/ui/loader";
import {
  SettingsGroup,
  SettingsPanel,
  SettingsRow,
} from "@desktop/components/settings";
import { useUpdateThrottleForm } from "@desktop/hooks/forms/use-update-throttle-form";
import { useVaultThrottle } from "@desktop/hooks/queries/core/use-vault-throttle";
import type { CoreThrottle } from "@desktop/lib/throttle";
import { RotateCwIcon } from "lucide-react";
import { useContext } from "react";

const directions = ["upload", "download"] as const;

export function VaultThrottleSettings() {
  const { t } = useAppTranslation("settings.vault.throttle");
  const { data, isError, isFetching, refetch } = useVaultThrottle();
  if (data)
    return (
      <SettingsGroup title={t("title")}>
        <SettingsPanel>
          {directions.map((direction) => (
            <ThrottleEditor
              key={direction}
              direction={direction}
              throttle={data}
            />
          ))}
        </SettingsPanel>
      </SettingsGroup>
    );
  const failed = isError && !isFetching;

  return (
    <SettingsGroup title={t("title")}>
      <SettingsPanel>
        <SettingsRow fullWidth>
          <div className="flex min-h-11 items-center gap-3 text-[13px]">
            {!failed && <Loader small />}
            <p role="status" className="text-muted-foreground flex-1">
              {t(failed ? "loadFailed" : "loading")}
            </p>
            {failed && (
              <Button size="sm" variant="secondary" onClick={() => refetch()}>
                <RotateCwIcon />
                {t("retry")}
              </Button>
            )}
          </div>
        </SettingsRow>
      </SettingsPanel>
    </SettingsGroup>
  );
}

function ThrottleEditor({
  direction,
  throttle,
}: {
  direction: (typeof directions)[number];
  throttle: CoreThrottle;
}) {
  const { t } = useAppTranslation("settings.vault.throttle");
  const disabled = useContext(FormDisabledContext);
  const { form, enabled, save, saving, saveFailed, saved } =
    useUpdateThrottleForm(throttle, direction);
  const message = t(
    saving
      ? "saving"
      : saveFailed
        ? "saveFailed"
        : saved
          ? "saved"
          : `${direction}.enabled.description`,
  );

  return (
    <form
      noValidate
      className="border-b last:border-b-0"
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled) void save();
      }}
    >
      <SettingsRow
        className="compact:py-3"
        title={t(`${direction}.enabled.label`)}
        description={message}
      >
        <span className="sr-only" role="status">
          {message}
        </span>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {saveFailed && (
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              disabled={disabled || saving}
            >
              <RotateCwIcon />
              {t("retry")}
            </Button>
          )}
          {enabled ? (
            <form.AppField name={`${direction}.limit`}>
              {(field) => (
                <field.Bandwith
                  min={0}
                  step="any"
                  className="w-24 px-2 tabular-nums"
                  label={{
                    title: t(`${direction}.limit.label`),
                    labelClassName: "sr-only",
                    containerClassName: "w-auto max-w-56",
                  }}
                />
              )}
            </form.AppField>
          ) : (
            <span className="text-muted-foreground text-[13px]">
              {t("unlimited")}
            </span>
          )}
          <form.AppField name={`${direction}.enabled`}>
            {(field) => (
              <field.Switch
                label={{
                  title: t(`${direction}.enabled.label`),
                  labelClassName: "sr-only",
                  containerClassName: "w-auto",
                }}
              />
            )}
          </form.AppField>
        </div>
      </SettingsRow>
    </form>
  );
}

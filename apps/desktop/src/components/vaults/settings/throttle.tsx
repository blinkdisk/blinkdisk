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
import { CheckIcon, RotateCwIcon, SaveIcon } from "lucide-react";

const directions = ["upload", "download"] as const;

export function VaultThrottleSettings() {
  const { t } = useAppTranslation("settings.vault.throttle");
  const { data, isError, isFetching, refetch } = useVaultThrottle();
  if (data) return <ThrottleEditor throttle={data} />;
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

function ThrottleEditor({ throttle }: { throttle: CoreThrottle }) {
  const { t } = useAppTranslation("settings.vault.throttle");
  const { form, values, isDirty, save, saveFailed, saved } =
    useUpdateThrottleForm(throttle);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <SettingsGroup
        title={t("title")}
        action={
          <div className="flex items-center gap-3">
            <span role="status" className="text-destructive text-[13px]">
              {isDirty && saveFailed && t("saveFailed")}
            </span>
            <form.AppForm>
              <form.Submit size="sm" className="w-fit" disabled={!isDirty}>
                {saved ? (
                  <CheckIcon />
                ) : saveFailed ? (
                  <RotateCwIcon />
                ) : (
                  <SaveIcon />
                )}
                {t(saved ? "saved" : saveFailed && isDirty ? "retry" : "save")}
              </form.Submit>
            </form.AppForm>
          </div>
        }
      >
        <SettingsPanel>
          {directions.map((direction) => (
            <SettingsRow
              key={direction}
              className="compact:py-3"
              title={t(`${direction}.enabled.label`)}
              description={t(`${direction}.enabled.description`)}
            >
              <div className="flex shrink-0 items-center gap-4">
                {values[direction].enabled ? (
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
          ))}
        </SettingsPanel>
      </SettingsGroup>
    </form>
  );
}

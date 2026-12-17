import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Artwork } from "@desktop/components/artwork";
import { SettingsCategory } from "@desktop/components/policy/category";
import { PolicyField } from "@desktop/components/policy/field";
import type { PolicyForm } from "@desktop/hooks/forms/use-policy-form";

const retentionPeriods = [
  "latest",
  "hourly",
  "daily",
  "weekly",
  "monthly",
  "annual",
] as const;

export function RetentionSettings({ form }: { form: PolicyForm }) {
  const { t } = useAppTranslation("policy.retention");

  return (
    <SettingsCategory
      id="retention"
      title={t("title")}
      description={t("description")}
    >
      <div className="divide-y">
        {retentionPeriods.map((period) => (
          <form.AppField key={period} name={`retention.${period}`}>
            {(field) => (
              <PolicyField>
                <field.Counter
                  className="ph-no-capture ph-mask h-9 tabular-nums"
                  min={0}
                  increaseLabel={t("increase", {
                    setting: t(`${period}.label`),
                  })}
                  decreaseLabel={t("decrease", {
                    setting: t(`${period}.label`),
                  })}
                  label={{
                    title: t(`${period}.label`),
                    description: t(`${period}.description`),
                    innerClassName: "gap-3",
                  }}
                />
              </PolicyField>
            )}
          </form.AppField>
        ))}
        <aside className="bg-muted/50 flex items-center gap-4 px-5 py-4">
          <Artwork name="clock" className="size-12 shrink-0" />
          <div>
            <h3 className="text-sm font-medium">{t("info.title")}</h3>
            <p className="text-muted-foreground mt-1 text-[13px] leading-5">
              {t("info.description")}
            </p>
          </div>
        </aside>
      </div>
    </SettingsCategory>
  );
}

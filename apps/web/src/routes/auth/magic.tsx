import { useStore } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { InputOTPSlot } from "@blinkdisk/ui/input-otp";
import { Trans } from "@blinkdisk/utils/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageFooter, PageHeading } from "@web/components/page";
import { useMagicCodeForm } from "@web/hooks/forms/use-magic-code-form";
import { AlertTriangleIcon, ArrowRightIcon } from "lucide-react";

export const Route = createFileRoute("/auth/magic")({
  component: RouteComponent,
});

function RouteComponent() {
  const search = Route.useSearch();
  const { t } = useAppTranslation("auth.magic");

  const form = useMagicCodeForm();
  const errors = useStore(form.store, (state) => state.errorMap);

  return (
    <>
      <PageHeading illustration="mailbox" title={t("title")}>
        {t("description")}
      </PageHeading>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit(e);
        }}
        className="flex flex-col gap-6"
      >
        <form.AppField name="code">
          {(field) => (
            <field.Code
              label={{
                title: t("code"),
                labelClassName: "sr-only",
                containerClassName: "ph-no-capture ph-mask",
              }}
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              maxLength={10}
              render={({ slots }) => (
                <div className="grid w-full grid-cols-2 gap-2 sm:gap-3">
                  {[0, 5].map((start) => (
                    <div className="grid grid-cols-5" key={start}>
                      {slots.slice(start, start + 5).map((slot, idx) => (
                        <InputOTPSlot
                          key={start + idx}
                          index={start + idx}
                          {...slot}
                          char={slot.char ?? undefined}
                          className="h-12 w-full text-base font-semibold"
                        />
                      ))}
                    </div>
                  ))}
                </div>
              )}
            />
          )}
        </form.AppField>
        {errors.onSubmit?.code &&
        (errors.onSubmit.code as unknown as string) === "INVALID_CODE" ? (
          <Alert variant="destructive">
            <AlertTriangleIcon />
            <AlertTitle>{t("invalid.title")}</AlertTitle>
            <AlertDescription>{t("invalid.description")}</AlertDescription>
          </Alert>
        ) : null}
        <form.AppForm>
          <form.Submit>
            {t("submit")}
            <ArrowRightIcon />
          </form.Submit>
        </form.AppForm>
      </form>
      <PageFooter>
        <Trans
          i18nKey="auth:magic.retry"
          components={[
            <Link
              key={0}
              to="/auth/login"
              from="/auth/magic"
              search={search}
            />,
          ]}
        />
      </PageFooter>
    </>
  );
}

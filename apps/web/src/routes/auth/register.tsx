import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Trans } from "@blinkdisk/utils/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageFooter, PageHeading } from "@web/components/page";
import { useRegisterForm } from "@web/hooks/forms/use-register-form";
import { ArrowRightIcon } from "lucide-react";
import { z } from "zod";

export const Route = createFileRoute("/auth/register")({
  component: RouteComponent,
  validateSearch: z.object({
    email: z.string().optional(),
  }),
});

function RouteComponent() {
  const { t } = useAppTranslation("auth.register");

  const search = Route.useSearch();

  const form = useRegisterForm({
    defaultValues: {
      email: search.email || "",
    },
  });

  return (
    <>
      <PageHeading illustration="devices" title={t("title")}>
        {t("description")}
      </PageHeading>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit(e);
        }}
        className="flex flex-col gap-5"
      >
        <div className="grid gap-x-3 gap-y-5 min-[23rem]:grid-cols-2">
          <form.AppField name="firstName">
            {(field) => (
              <field.Text
                autoComplete="given-name"
                label={{ title: t("firstName.label") }}
                placeholder={t("firstName.placeholder")}
              />
            )}
          </form.AppField>
          <form.AppField name="lastName">
            {(field) => (
              <field.Text
                autoComplete="family-name"
                label={{ title: t("lastName.label") }}
                placeholder={t("lastName.placeholder")}
              />
            )}
          </form.AppField>
        </div>
        <form.AppField name="email">
          {(field) => (
            <field.Text
              type="email"
              autoComplete="email"
              label={{ title: t("email.label") }}
              placeholder={t("email.placeholder")}
            />
          )}
        </form.AppField>
        <form.AppField name="terms">
          {(field) => (
            <field.Checkbox
              className="mt-0.5"
              label={{
                title: (
                  <Trans
                    i18nKey="auth:register.terms.label"
                    components={[
                      <a
                        key={0}
                        href={`${process.env.MARKETING_URL}/terms`}
                        target="_blank"
                        rel="noreferrer"
                      />,
                      <a
                        key={1}
                        href={`${process.env.MARKETING_URL}/privacy`}
                        target="_blank"
                        rel="noreferrer"
                      />,
                    ]}
                  />
                ),
                innerClassName: "items-start gap-2.5",
                labelClassName: "block text-[0.8125rem] font-normal leading-5",
              }}
            />
          )}
        </form.AppField>
        <form.AppForm>
          <form.Submit>
            {t("submit")}
            <ArrowRightIcon />
          </form.Submit>
        </form.AppForm>
      </form>
      <PageFooter>
        <Trans
          i18nKey="auth:register.loginText"
          components={[
            <Link
              key={0}
              to="/auth/login"
              from="/auth/register"
              search={search}
            />,
          ]}
        />
      </PageFooter>
    </>
  );
}

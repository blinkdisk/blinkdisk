import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Trans } from "@blinkdisk/utils/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageFooter, PageHeading } from "@web/components/page";
import { useLoginForm } from "@web/hooks/forms/use-login-form";
import { ArrowRightIcon } from "lucide-react";

export const Route = createFileRoute("/auth/login")({
  component: RouteComponent,
});

function RouteComponent() {
  const search = Route.useSearch();

  const { t } = useAppTranslation("auth.login");
  const form = useLoginForm();

  return (
    <>
      <PageHeading illustration="chalet" title={t("title")}>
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
        <form.AppForm>
          <form.Submit>
            {t("submit")}
            <ArrowRightIcon />
          </form.Submit>
        </form.AppForm>
      </form>
      <PageFooter>
        <Trans
          i18nKey="auth:login.registerText"
          components={[
            <Link
              key={0}
              to="/auth/register"
              from="/auth/login"
              search={search}
            />,
          ]}
        />
      </PageFooter>
    </>
  );
}

import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Trans } from "@blinkdisk/utils/i18n";
import { Link } from "@tanstack/react-router";
import { PageHeading } from "@web/components/page";
import { ArrowLeftIcon } from "lucide-react";

type ErrorPageProps = { reason: "default" | "not-found" };

export function ErrorPage({ reason }: ErrorPageProps) {
  const { t } = useAppTranslation(`error.pages.${reason}`);

  return (
    <>
      <PageHeading illustration="lantern" title={t("title")}>
        <Trans
          i18nKey={`error:pages.${reason}.description`}
          components={[<a key={0} href="mailto:support@blinkdisk.com" />]}
        />
      </PageHeading>
      <Button render={<Link to="/" />} nativeButton={false}>
        <ArrowLeftIcon />
        {t("button")}
      </Button>
    </>
  );
}

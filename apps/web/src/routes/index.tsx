import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeading } from "@web/components/page";
import { DownloadIcon } from "lucide-react";

export const Route = createFileRoute("/")({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useAppTranslation("auth.web.download");

  return (
    <>
      <PageHeading illustration="devices" title={t("title")}>
        {t("description")}
      </PageHeading>
      <Button
        render={
          <a
            href={`${process.env.MARKETING_URL}/download`}
            target="_blank"
            rel="noreferrer"
          />
        }
        nativeButton={false}
      >
        <DownloadIcon />
        {t("button")}
      </Button>
    </>
  );
}

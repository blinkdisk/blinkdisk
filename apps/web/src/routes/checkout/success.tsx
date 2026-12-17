import { APP_SCHEME } from "@blinkdisk/constants/app";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeading } from "@web/components/page";
import Confetti from "js-confetti";
import { ArrowUpRightIcon } from "lucide-react";
import { useEffect } from "react";

export const Route = createFileRoute("/checkout/success")({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useAppTranslation("subscription.checkoutSuccess");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const confetti = new Confetti();
    confetti.addConfetti({
      confettiNumber: 70,
      confettiColors: ["#7065ef", "#93a6ff", "#ffba5e", "#69ccb2"],
    });
    return () => {
      confetti.clearCanvas();
      confetti.destroyCanvas();
    };
  }, []);

  return (
    <>
      <PageHeading illustration="balloon" title={t("title")}>
        {t("description")}
      </PageHeading>
      <Button onClick={() => window.open(`${APP_SCHEME}://checkout_completed`)}>
        {t("openApp")}
        <ArrowUpRightIcon />
      </Button>
    </>
  );
}

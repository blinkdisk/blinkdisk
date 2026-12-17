import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { usePaymentAction } from "@desktop/hooks/mutations/use-payment-action";
import { toast } from "sonner";

export function useOpenBillingPortal() {
  const { t } = useAppTranslation("subscription.portal");

  return usePaymentAction(
    "portal",
    async (_, { payment, isCurrentAccount }) => {
      const opening = payment.portal.query().then(({ url }) => {
        if (isCurrentAccount()) return window.electron.shell.open.browser(url);
      });

      toast.promise(opening, {
        loading: t("loading.title"),
        description: t("loading.description"),
      });
      await opening;
      if (isCurrentAccount())
        toast.success(t("success.title"), {
          description: t("success.description"),
        });
    },
    () =>
      toast.error(t("error.title"), { description: t("error.description") }),
  );
}

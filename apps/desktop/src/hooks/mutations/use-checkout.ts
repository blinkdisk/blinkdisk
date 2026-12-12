import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZCreateCheckoutType } from "@blinkdisk/schemas/payment";
import { usePaymentAction } from "@desktop/hooks/mutations/use-payment-action";
import { toast } from "sonner";

type UseCheckoutOptions = {
  onSuccess?: (payload: { url: string }) => void;
};

export function useCheckout({ onSuccess }: UseCheckoutOptions = {}) {
  const { t } = useAppTranslation("subscription.upgradeDialog.checkout.toast");

  return usePaymentAction<ZCreateCheckoutType>(
    "subscription",
    async ({ priceId }, { payment, isCurrentAccount }) => {
      const res = await payment.checkout.mutate({ priceId });
      if (!isCurrentAccount()) return;
      const url = new URL(`${process.env.WEB_URL}/checkout/redirect`);

      url.searchParams.append("id", res.id);
      url.searchParams.append("url", res.url);

      await window.electron.shell.open.browser(url.toString());
      if (!isCurrentAccount()) return;

      toast.success(t("title"), {
        description: t("description"),
      });

      onSuccess?.({ url: url.toString() });
    },
  );
}

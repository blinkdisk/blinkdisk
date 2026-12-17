import type { ZChangePlan } from "@blinkdisk/schemas/payment";
import { usePaymentAction } from "@desktop/hooks/mutations/use-payment-action";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useQueryClient } from "@tanstack/react-query";

type UseChangePlan = {
  onSuccess?: () => void;
};

export function useChangePlan({ onSuccess }: UseChangePlan = {}) {
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();

  return usePaymentAction<ZChangePlan>(
    "subscription",
    async ({ priceId }, { payment, isCurrentAccount }) => {
      await payment.changePlan.mutate({ priceId });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.subscription.detail(),
      });

      if (isCurrentAccount()) onSuccess?.();
    },
  );
}

import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { createTrpcClient, getAccountIdFromHash } from "@desktop/lib/trpc";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

type PaymentContext = {
  payment: ReturnType<typeof createTrpcClient>["payment"];
  isCurrentAccount: () => boolean;
};

export function usePaymentAction<Values = void>(
  action: "subscription" | "portal",
  run: (values: Values, context: PaymentContext) => Promise<void>,
  onError: (error: Error) => void = showErrorToast,
) {
  const { accountId, isOnlineAccount } = useAccountId();
  const queryClient = useQueryClient();
  const mutationKey = ["payment", accountId, action];
  // Both the page and the dialog can remount while a request is pending.
  const isPending = useIsMutating({ mutationKey }) > 0;
  const isCurrentAccount = () =>
    !!isOnlineAccount &&
    getAccountIdFromHash(window.location.hash) === accountId;
  const canStart = () =>
    isCurrentAccount() && !queryClient.isMutating({ mutationKey });

  const { mutate, mutateAsync } = useMutation({
    mutationKey,
    // Fail immediately when offline. Never replay a payment on reconnect.
    networkMode: "always",
    mutationFn: async (values: Values) => {
      if (!accountId || !isCurrentAccount()) return;
      await run(values, {
        payment: createTrpcClient(accountId).payment,
        isCurrentAccount,
      });
    },
    onError: (error) => {
      if (isCurrentAccount()) onError(error);
    },
  });

  return {
    isPending,
    mutate: (values: Values) => {
      if (canStart()) mutate(values);
    },
    mutateAsync: async (values: Values) => {
      if (canStart()) await mutateAsync(values);
    },
  };
}

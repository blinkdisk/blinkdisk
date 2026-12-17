import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useEffect } from "react";
import { toast } from "sonner";

type Bridge = Window["electron"]["backupPause"];
type State = Awaited<ReturnType<Bridge["get"]>>;
type Change = Parameters<Bridge["set"]>[0];
export type BackupPauseUntil = State["until"];

const key = ["app", "backupPause"] as const;
const BackupPauseContext = createContext<{
  data?: State;
  loading: boolean;
  pending?: Change;
  retry: () => void;
  set: (change: Change) => void;
} | null>(null);

export function BackupPauseProvider({ children }: { children: ReactNode }) {
  const { t } = useAppTranslation("settings.backupPause");
  const bridge = window.electron.backupPause;
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    enabled: !!bridge,
    queryFn: () => bridge.get(),
    networkMode: "always",
    refetchOnWindowFocus: "always",
    retry: false,
  });

  useEffect(() => {
    return bridge?.change((state) => {
      // A late read on window focus must not undo a change from the tray.
      void client.cancelQueries({ queryKey: key });
      client.setQueryData(key, state);
    });
  }, [bridge, client]);

  const update = useMutation({
    mutationFn: (change: Change) => bridge.set(change),
    networkMode: "always",
    retry: false,
    onSuccess: (state) => {
      void client.cancelQueries({ queryKey: key });
      client.setQueryData(key, state);
    },
    onError: () => {
      toast.error(t("saveError"));
      void client.invalidateQueries({ queryKey: key });
    },
  });

  if (!bridge) return children;
  return (
    <BackupPauseContext.Provider
      value={{
        data: query.isError ? undefined : query.data,
        loading: query.isPending || (query.isError && query.isFetching),
        pending: update.isPending ? update.variables : undefined,
        retry: query.refetch,
        set: update.mutate,
      }}
    >
      {children}
    </BackupPauseContext.Provider>
  );
}

export function useBackupPause() {
  return useContext(BackupPauseContext);
}

export function scheduledHolds(state: State | undefined, network: boolean) {
  return {
    battery: !!(state?.pauseOnBattery && state.onBattery),
    metered: !!(network && state?.pauseOnMetered && state.metered),
  };
}

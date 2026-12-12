import { useQueryKey } from "@desktop/hooks/use-query-key";
import { queryOptions, useQuery } from "@tanstack/react-query";

export function useDirectoryEmptyOptions() {
  const { queryKeys } = useQueryKey();

  return (directoryPath: string | undefined) =>
    queryOptions({
      queryKey: queryKeys.directory.empty(directoryPath),
      networkMode: "always",
      refetchOnReconnect: true,
      staleTime: 0,
      gcTime: 0,
      retry: false,
      queryFn: async () => {
        if (!directoryPath) return false;

        return await window.electron.vault.restore.checkEmpty({
          directoryPath,
        });
      },
      enabled: !!directoryPath,
    });
}

export function useDirectoryEmpty(directoryPath: string | undefined) {
  const options = useDirectoryEmptyOptions();
  return useQuery(options(directoryPath));
}

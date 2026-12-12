import { usePlatform } from "@desktop/hooks/queries/use-platform";
import { useOnboarding } from "@desktop/hooks/state/use-onboarding";
import {
  buildSuggestedFolders,
  type FolderSizes,
  resolveFolders,
  summarizeSelection,
} from "@desktop/lib/onboarding";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

const folderSizeKey = (path: string) => ["onboarding", "folder-size", path];

function useFolderSizes(paths: string[], enabled: boolean) {
  return useQueries({
    queries: paths.map((path) => ({
      networkMode: "always" as const,
      queryKey: folderSizeKey(path),
      queryFn: async () => {
        const size = await window.electron.fs.folderSize(path);
        // The size estimator also returns zero when a drive has disappeared.
        if (size === 0 && !(await window.electron.fs.isDirectory(path)))
          return null;
        return Number.isFinite(size) && size >= 0 ? size : null;
      },
      staleTime: Number.POSITIVE_INFINITY,
      retry: false,
      retryOnMount: false,
      enabled,
    })),
    combine: (results): FolderSizes =>
      Object.fromEntries(
        paths.map((path, index) => {
          const result = results[index];
          return [path, result?.isError ? null : result?.data];
        }),
      ),
  });
}

export function useOnboardingFolders() {
  const { view, selection, customPaths } = useOnboarding();
  const { data: platform } = usePlatform();
  const queryClient = useQueryClient();

  const {
    data: suggested,
    isError,
    refetch,
  } = useQuery({
    networkMode: "always",
    queryKey: ["onboarding", "suggested-folders"],
    queryFn: async () =>
      buildSuggestedFolders(await window.electron.fs.suggestedFolders()),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    retryOnMount: false,
  });

  const folders = useMemo(
    () =>
      suggested || isError
        ? resolveFolders(suggested ?? [], customPaths, selection)
        : undefined,
    [suggested, isError, customPaths, selection],
  );
  const selected = useMemo(
    () => (folders || []).filter((folder) => folder.selected),
    [folders],
  );
  const selectedPaths = useMemo(
    () => selected.map((folder) => folder.path),
    [selected],
  );

  // Reading a folder makes macOS ask for access to it, so wait there until
  // the folders are confirmed instead of prompting for every suggestion.
  const isMeasuring =
    view !== "welcome" &&
    (view !== "folders" || (platform !== undefined && platform !== "macos"));

  const sizes = useFolderSizes(selectedPaths, isMeasuring);
  const summary = useMemo(
    () => summarizeSelection(folders, sizes),
    [folders, sizes],
  );

  function retrySizes() {
    for (const path of selectedPaths) {
      if (sizes[path] !== null) continue;
      void queryClient.invalidateQueries({ queryKey: folderSizeKey(path) });
    }
  }

  return {
    folders,
    selected,
    sizes,
    summary,
    isMeasuring,
    suggestionsFailed: isError,
    retrySuggestions: refetch,
    retrySizes,
  };
}

import { usePlatform } from "@desktop/hooks/queries/use-platform";
import { useOnboarding } from "@desktop/hooks/state/use-onboarding";
import {
  buildSuggestedFolders,
  type FolderSizes,
  resolveFolders,
  summarizeSelection,
} from "@desktop/lib/onboarding";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

const folderSizeKey = (path: string) => ["onboarding", "folder-size", path];

function useFolderSizes(paths: string[], enabled: boolean) {
  return useQueries({
    queries: paths.map((path) => ({
      networkMode: "always" as const,
      queryKey: folderSizeKey(path),
      queryFn: async () => {
        const size = await window.electron.fs.folderSize(path);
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
  const [checkAll, setCheckAll] = useState(false);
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
  const visible = view === "folders" ? folders : selected;
  const paths = useMemo(
    () => (visible ?? []).map((folder) => folder.path),
    [visible],
  );

  // On macOS reading a folder can trigger a system permission prompt.
  const deferChecks = view === "folders" && platform === "macos" && !checkAll;
  const isMeasuring =
    view !== "welcome" &&
    (view !== "folders" || (platform !== undefined && !deferChecks));

  const sizes = useFolderSizes(paths, isMeasuring);
  const summary = useMemo(
    () => summarizeSelection(folders, sizes),
    [folders, sizes],
  );

  function retrySizes() {
    for (const { path } of selected) {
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
    checkSizes:
      deferChecks && paths.some((path) => sizes[path] == null)
        ? () => setCheckAll(true)
        : undefined,
    suggestionsFailed: isError,
    retrySuggestions: refetch,
    retrySizes,
  };
}

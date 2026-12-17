import { useSourceList } from "@desktop/hooks/queries/core/use-source-list";
import type { SelectedProfile } from "@desktop/hooks/use-profile";
import { useSourceId } from "@desktop/hooks/use-source-id";
import { useMemo } from "react";

export function useSource(
  sourceId?: string,
  options: { profile?: SelectedProfile } = {},
) {
  const {
    data: sources,
    isPending,
    isError,
    refetch,
  } = useSourceList(
    options.profile === undefined ? undefined : { profile: options.profile },
  );
  const { sourceId: defaultSourceId } = useSourceId();

  const source = useMemo(() => {
    return sources?.find(
      (source) => source.id === (sourceId || defaultSourceId),
    );
  }, [sources, sourceId, defaultSourceId]);

  return { data: source, isPending, isError, refetch };
}

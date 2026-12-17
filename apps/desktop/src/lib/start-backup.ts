import type { Profile } from "@desktop/hooks/use-profile";
import { kopiaParamsFromProfile } from "@desktop/lib/profile";
import { vaultApi } from "@desktop/lib/vault";

type UploadResult = { sources: Record<string, { success: boolean }> };

export function startBackup(vaultId: string, profile: Profile, path?: string) {
  return vaultApi(vaultId).post<UploadResult>(
    "/api/v1/sources/upload",
    {},
    {
      params: {
        ...kopiaParamsFromProfile(profile),
        ...(path && { path }),
      },
    },
  );
}

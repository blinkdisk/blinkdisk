import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { cn } from "@blinkdisk/utils/class";
import { Artwork } from "@desktop/components/artwork";
import { providerIcons } from "@desktop/components/icons/providers/index";

export function ProviderArt({
  provider,
  className,
}: {
  provider: ZVaultType["provider"];
  className?: string;
}) {
  const type = resolveStorageProviderType(provider);
  const Icon = providerIcons[type];
  return (
    <span
      className={cn("grid size-13 shrink-0 place-items-center", className)}
      aria-hidden="true"
    >
      {type === "CLOUDBLINK" ? (
        <Artwork name="cloud" className="size-full" />
      ) : type === "EXTERNAL_DRIVE" ? (
        <Artwork name="drive" className="size-full" />
      ) : (
        <Icon className="size-4/5" />
      )}
    </span>
  );
}

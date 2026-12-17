import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { cn } from "@blinkdisk/utils/class";
import { providerIcons } from "@desktop/components/icons/providers/index";

export function ProviderArt({
  provider,
  className,
}: {
  provider: ZVaultType["provider"];
  className?: string;
}) {
  const Icon = providerIcons[resolveStorageProviderType(provider)];
  return (
    <span className={cn("size-10 shrink-0", className)} aria-hidden="true">
      <Icon className="size-full" />
    </span>
  );
}

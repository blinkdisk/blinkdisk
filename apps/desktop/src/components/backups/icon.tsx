import { getStorageProvider } from "@blinkdisk/constants/providers";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { CloudUploadIcon, HardDriveUploadIcon } from "lucide-react";

export function BackupIcon({ className }: { className?: string }) {
  const { data: vault } = useVault();
  const Icon =
    vault && getStorageProvider(vault.provider)?.local
      ? HardDriveUploadIcon
      : CloudUploadIcon;
  return <Icon className={className} />;
}

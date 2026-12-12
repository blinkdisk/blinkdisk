import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Artwork } from "@desktop/components/artwork";
import { Empty } from "@desktop/components/empty";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useCreateSourceDialog } from "@desktop/hooks/state/use-create-source-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { inspectDrop } from "@desktop/lib/source-selection";
import { useEffect, useState } from "react";
import { toast } from "sonner";

function dialogOpen() {
  return !!document.querySelector('[role="dialog"], [role="alertdialog"]');
}

export function SourceDropzone() {
  const { t } = useAppTranslation("folder");
  const { accountId } = useAccountId();
  const { data: vault } = useVault();
  const { running } = useVaultStatus();
  const vaultId = vault?.id;
  const { isOpen, openCreateSource } = useCreateSourceDialog();
  const [drag, setDrag] = useState<"single" | "multiple" | null>(null);

  useEffect(() => {
    let active = true;
    let checking = false;
    const canDrop = () =>
      active && running && vaultId && !checking && !isOpen && !dialogOpen();

    function handleDragOver(event: DragEvent) {
      const transfer = event.dataTransfer;
      if (!transfer?.types.includes("Files")) return;
      event.preventDefault();
      if (!canDrop()) {
        transfer.dropEffect = "none";
        setDrag(null);
        return;
      }

      const files = Array.from(transfer.items).filter(
        (item) => item.kind === "file",
      );
      transfer.dropEffect = files.length > 1 ? "none" : "copy";
      setDrag(files.length > 1 ? "multiple" : "single");
    }

    function clearDrag() {
      setDrag(null);
    }

    function handleDragLeave(event: DragEvent) {
      const target = event.relatedTarget;
      if (
        !target ||
        target === document.body ||
        target === document.documentElement
      )
        setDrag(null);
    }

    async function handleDrop(event: DragEvent) {
      const transfer = event.dataTransfer;
      if (!transfer?.types.includes("Files")) return;
      event.preventDefault();
      setDrag(null);
      if (!vaultId || !canDrop()) return;

      checking = true;
      const selection = await inspectDrop(vaultId, transfer.files);
      checking = false;
      if (!canDrop()) return;
      if ("error" in selection) {
        toast.error(t(`selection.${selection.error}`));
        return;
      }
      openCreateSource(selection);
    }

    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("dragleave", handleDragLeave);
    window.addEventListener("drop", handleDrop);
    window.addEventListener("blur", clearDrag);

    return () => {
      active = false;
      setDrag(null);
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("dragleave", handleDragLeave);
      window.removeEventListener("drop", handleDrop);
      window.removeEventListener("blur", clearDrag);
    };
  }, [accountId, vaultId, running, isOpen, openCreateSource, t]);

  if (!drag || !vault) return null;

  return (
    <div
      role="status"
      className="ph-no-capture bg-background/75 pointer-events-none fixed inset-3 z-[100] flex items-center justify-center rounded-3xl border-2 border-dashed border-primary/70 backdrop-blur-md"
    >
      <Empty
        icon={<Artwork name="folder" className="size-24" />}
        title={t(drag === "multiple" ? "selection.multiple" : "dropzone.title")}
        description={t("dropzone.description", { vault: vault.name })}
        containerClassName="[overflow-wrap:anywhere]"
      />
    </div>
  );
}

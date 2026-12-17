import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Artwork } from "@desktop/components/artwork";
import { Empty } from "@desktop/components/empty";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useCreateSourceDialog } from "@desktop/hooks/state/use-create-source-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { inspectDrop } from "@desktop/lib/source-selection";
import { useRouterState } from "@tanstack/react-router";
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
  const { vaultId } = useVaultId();
  const path = useRouterState({ select: ({ location }) => location.pathname });
  const { isOpen, waitingFor, openCreateSource } = useCreateSourceDialog();
  const [drag, setDrag] = useState<"single" | "multiple" | "checking" | null>(
    null,
  );

  useEffect(() => {
    let checking: AbortController | undefined;
    const canDrop = () =>
      running &&
      accountId &&
      vaultId &&
      vaultId === vault?.id &&
      !checking &&
      !isOpen &&
      !waitingFor &&
      !dialogOpen();

    function handleDragOver(event: DragEvent) {
      const transfer = event.dataTransfer;
      if (!transfer?.types.includes("Files")) return;
      event.preventDefault();
      if (!canDrop()) {
        transfer.dropEffect = "none";
        if (!checking) setDrag(null);
        return;
      }

      const files = Array.from(transfer.items).filter(
        (item) => item.kind === "file",
      );
      transfer.dropEffect = "copy";
      setDrag(files.length > 1 ? "multiple" : "single");
    }

    function clearDrag() {
      if (!checking) setDrag(null);
    }

    function cancelChecks(event: KeyboardEvent) {
      if (event.key !== "Escape" || !checking) return;
      checking.abort();
      checking = undefined;
      clearDrag();
    }

    function handleDragLeave(event: DragEvent) {
      const target = event.relatedTarget;
      if (
        !target ||
        target === document.body ||
        target === document.documentElement
      )
        clearDrag();
    }

    async function handleDrop(event: DragEvent) {
      const transfer = event.dataTransfer;
      if (!transfer?.types.includes("Files")) return;
      event.preventDefault();
      clearDrag();
      if (!vaultId || !canDrop()) return;

      checking = new AbortController();
      const { signal } = checking;
      if (transfer.files.length > 1) setDrag("checking");
      const selection = await inspectDrop(
        vaultId,
        transfer.files,
        signal,
      ).catch(() => ({ error: "unavailable" as const }));
      if (signal.aborted) return;
      checking = undefined;
      clearDrag();
      if (!canDrop()) return;
      if ("error" in selection) {
        toast.error(t(`selection.${selection.error}`));
        return;
      }
      if ("items" in selection) {
        if (selection.skipped)
          toast.info(t("selection.skipped", { count: selection.skipped }));
        openCreateSource(selection.items);
      } else openCreateSource(selection);
    }

    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("dragleave", handleDragLeave);
    window.addEventListener("drop", handleDrop);
    window.addEventListener("blur", clearDrag);
    window.addEventListener("keydown", cancelChecks);

    return () => {
      checking?.abort();
      setDrag(null);
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("dragleave", handleDragLeave);
      window.removeEventListener("drop", handleDrop);
      window.removeEventListener("blur", clearDrag);
      window.removeEventListener("keydown", cancelChecks);
    };
  }, [
    accountId,
    vaultId,
    vault?.id,
    running,
    isOpen,
    waitingFor,
    openCreateSource,
    path,
    t,
  ]);

  if (!drag || !vault) return null;

  return (
    <div
      role="status"
      className="ph-no-capture ph-mask bg-background/75 pointer-events-none fixed inset-3 z-[100] flex items-center justify-center rounded-3xl border-2 border-dashed border-primary/70 backdrop-blur-md"
    >
      <Empty
        icon={<Artwork name="folder" className="size-24" />}
        title={t(
          drag === "checking"
            ? "dropzone.checking"
            : drag === "multiple"
              ? "dropzone.multiple"
              : "dropzone.title",
        )}
        description={
          drag === "checking"
            ? t("dropzone.cancel")
            : t("dropzone.description", { vault: vault.name })
        }
        containerClassName="[overflow-wrap:anywhere]"
      />
    </div>
  );
}

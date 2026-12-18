import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Artwork } from "@desktop/components/artwork";
import { Empty } from "@desktop/components/empty";
import { DropVaultPicker } from "@desktop/components/sources/drop-vault-picker";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useVaultList } from "@desktop/hooks/queries/use-vault-list";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useCreateSourceDialog } from "@desktop/hooks/state/use-create-source-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { inspectDrop } from "@desktop/lib/source-selection";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

function dialogOpen() {
  return !!document.querySelector('[role="dialog"], [role="alertdialog"]');
}

type PendingDrop = {
  files: File[];
  from: string;
  destination?: string;
};

export function SourceDropzone() {
  const { t } = useAppTranslation("folder");
  const { accountId } = useAccountId();
  const { data: vault } = useVault();
  const { data: vaults } = useVaultList();
  const onlyVault = vaults?.length === 1 ? vaults[0] : undefined;
  const onlyVaultId = onlyVault?.id;
  const { running } = useVaultStatus();
  const { vaultId } = useVaultId();
  const destination = vaultId ? vault : onlyVault;
  const navigate = useNavigate({ from: "/$accountId" });
  const { route, path } = useRouterState({
    select: ({ matches }) => ({
      route: matches.at(-1)?.routeId,
      path: matches.at(-1)?.pathname ?? "",
    }),
  });
  const [pending, setPending] = useState<PendingDrop | null>(null);
  const { isOpen, waitingFor, openCreateSource } = useCreateSourceDialog();
  const [drag, setDrag] = useState<"single" | "multiple" | "checking" | null>(
    null,
  );

  const queueDrop = useCallback(
    (files: File[], target?: string) => {
      const drop = { files, from: path, destination: target };
      setPending(drop);
      if (!target) return;
      void navigate({
        to: "/$accountId/$vaultId",
        params: { vaultId: target },
      }).catch(() => {
        setPending((current) => (current === drop ? null : current));
        toast.error(t("selection.unavailable"));
      });
    },
    [navigate, path, t],
  );

  useEffect(() => {
    let checking: AbortController | undefined;
    const ready = vaultId && running && vaultId === vault?.id;
    const canDrop = () =>
      accountId &&
      route !== "/$accountId/loading" &&
      (!vaultId || ready) &&
      !checking &&
      !isOpen &&
      !waitingFor &&
      !dialogOpen();

    function handleDragOver(event: DragEvent) {
      const transfer = event.dataTransfer;
      if (!transfer?.types.includes("Files")) return;
      event.preventDefault();
      if (pending || !canDrop()) {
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
      if (event.key !== "Escape") return;
      checking?.abort();
      checking = undefined;
      setPending(null);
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

    function handleDrop(event: DragEvent) {
      const transfer = event.dataTransfer;
      if (!transfer?.types.includes("Files")) return;
      event.preventDefault();
      clearDrag();
      if (pending || !canDrop()) return;
      if (!vaultId) {
        if (!transfer.files.length) {
          toast.error(t("selection.unreadable"));
          return;
        }
        // The native FileList expires when the drop event returns. Keep its
        // files in this account's layout, never in URLs or navigation history.
        queueDrop(Array.from(transfer.files), onlyVaultId);
        return;
      }
      return review(vaultId, transfer.files);
    }

    async function review(destination: string, files: ArrayLike<File>) {
      checking = new AbortController();
      const { signal } = checking;
      if (files.length > 1) setDrag("checking");
      const selection = await inspectDrop(destination, files, signal).catch(
        () => ({ error: "unavailable" as const }),
      );
      if (signal.aborted) return;
      checking = undefined;
      setPending(null);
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

    if (pending && path !== pending.from) {
      if (
        !vaultId ||
        pending.destination !== vaultId ||
        route !== "/$accountId/$vaultId/"
      ) {
        setPending(null);
      } else if (ready) {
        if (canDrop()) void review(vaultId, pending.files);
        else setPending(null);
      }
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
    onlyVaultId,
    queueDrop,
    pending,
    route,
    path,
    t,
  ]);

  if (pending && !pending.destination && path === pending.from) {
    return (
      <DropVaultPicker
        vaults={vaults ?? []}
        count={pending.files.length}
        onCancel={() => setPending(null)}
        onChoose={(target) => queueDrop(pending.files, target)}
      />
    );
  }

  if (!drag) return null;

  return (
    <div
      role="status"
      className="bg-background/75 pointer-events-none fixed inset-3 z-[100] flex items-center justify-center rounded-3xl border-2 border-dashed border-primary/70 backdrop-blur-md"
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
          drag === "checking" ? (
            t("dropzone.cancel")
          ) : destination ? (
            <span className="ph-mask">
              {t("dropzone.description", { vault: destination.name })}
            </span>
          ) : (
            t("dropzone.choose")
          )
        }
        containerClassName="[overflow-wrap:anywhere]"
      />
    </div>
  );
}

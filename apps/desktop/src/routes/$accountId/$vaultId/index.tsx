import { VaultOverview } from "@desktop/components/vaults/overview";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useCreateSourceDialog } from "@desktop/hooks/state/use-create-source-dialog";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";

export const Route = createFileRoute("/$accountId/$vaultId/")({
  component: RouteComponent,
  validateSearch: z.object({ addSource: z.boolean().optional() }),
});

function RouteComponent() {
  const { data: vault } = useVault();
  const { status } = useVaultStatus();
  const { addSource } = Route.useSearch();
  const { vaultId } = Route.useParams();
  const navigate = Route.useNavigate();
  const { openCreateSource } = useCreateSourceDialog();

  useEffect(() => {
    if (
      !addSource ||
      status !== "RUNNING" ||
      vault?.id !== vaultId ||
      vault.status !== "ACTIVE"
    )
      return;
    openCreateSource();
    void navigate({
      search: (current) => ({ ...current, addSource: undefined }),
      replace: true,
    });
  }, [addSource, status, vault, vaultId, openCreateSource, navigate]);

  return <VaultOverview vault={status === "RUNNING" ? vault : undefined} />;
}

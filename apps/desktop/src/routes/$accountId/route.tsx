import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { MoveVaultsDialog } from "@desktop/components/dialogs/move-vaults";
import { Layout } from "@desktop/components/layout";
import { SourceDropzone } from "@desktop/components/sources/dropzone";
import { BackupPauseProvider } from "@desktop/hooks/use-backup-pause";
import { useSpaceUpdate } from "@desktop/hooks/use-space-update";
import { useSubscriptionWatch } from "@desktop/hooks/use-subscription-watch";
import { useSyncListener } from "@desktop/hooks/use-sync-listener";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/$accountId")({
  beforeLoad: ({ params: { accountId } }) => {
    if (
      accountId !== LOCAL_ACCOUNT_ID &&
      !window.electron.store.get(`accounts.${accountId}.active`)
    )
      throw redirect({
        to: "/$accountId",
        params: { accountId: LOCAL_ACCOUNT_ID },
        replace: true,
      });
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { accountId } = Route.useParams();
  useSubscriptionWatch();
  useSyncListener();
  useSpaceUpdate();

  return (
    <BackupPauseProvider>
      <Layout key={accountId}>
        <SourceDropzone />
        <MoveVaultsDialog />
        <Outlet />
      </Layout>
    </BackupPauseProvider>
  );
}

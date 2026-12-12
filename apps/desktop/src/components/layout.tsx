import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { SidebarInset, useSidebar } from "@blinkdisk/ui/sidebar";
import { CreateVaultDialog } from "@desktop/components/dialogs/create-vault/index";
import { UpgradeDialog } from "@desktop/components/dialogs/upgrade";
import { Sidebar } from "@desktop/components/sidebar/index";
import { PanelLeftOpenIcon } from "lucide-react";
import type { ReactNode } from "react";

export type LayoutProps = {
  children?: ReactNode;
};

export function Layout({ children }: LayoutProps) {
  const { open, toggleSidebar } = useSidebar();
  const { t } = useAppTranslation("sidebar.links");
  return (
    <>
      <Sidebar />
      {!open && (
        <Button
          className="mx-1.5 mt-4 size-8 shrink-0"
          size="icon"
          variant="ghost"
          onClick={toggleSidebar}
          aria-label={t("show")}
          title={t("show")}
          aria-keyshortcuts="Control+B Meta+B"
        >
          <PanelLeftOpenIcon />
        </Button>
      )}
      <CreateVaultDialog />
      <UpgradeDialog />
      <SidebarInset
        id="desktop-content"
        tabIndex={-1}
        className="desktop-content min-w-0 overflow-hidden"
      >
        {children}
      </SidebarInset>
    </>
  );
}

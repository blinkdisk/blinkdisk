import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { SidebarInset, useSidebar } from "@blinkdisk/ui/sidebar";
import { CreateVaultDialog } from "@desktop/components/dialogs/create-vault/index";
import { UpgradeDialog } from "@desktop/components/dialogs/upgrade";
import { Sidebar } from "@desktop/components/sidebar/index";
import { SidebarRestores } from "@desktop/components/sidebar/restores";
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
        <div className="mx-1.5 mt-4 flex shrink-0 flex-col items-center gap-2">
          <Button
            className="size-8"
            size="icon"
            variant="ghost"
            onClick={toggleSidebar}
            aria-label={t("show")}
            title={t("show")}
            aria-keyshortcuts="Control+B Meta+B"
          >
            <PanelLeftOpenIcon />
          </Button>
          <SidebarRestores collapsed />
        </div>
      )}
      <CreateVaultDialog />
      <UpgradeDialog />
      <SidebarInset
        id="desktop-content"
        tabIndex={-1}
        className="desktop-content min-w-0 overflow-hidden outline-none"
      >
        {children}
      </SidebarInset>
    </>
  );
}

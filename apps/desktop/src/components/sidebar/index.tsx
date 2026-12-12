import { Logo } from "@blinkdisk/components/logo";
import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { Button } from "@blinkdisk/ui/button";
import {
  Sidebar as SidebarContainer,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@blinkdisk/ui/sidebar";
import { cn } from "@blinkdisk/utils/class";
import { AccountPreview } from "@desktop/components/accounts/preview";
import { AccountSelectDropdown } from "@desktop/components/accounts/select-dropdown";
import { providerIcons } from "@desktop/components/icons/providers/index";
import { SidebarAlerts } from "@desktop/components/sidebar/alerts";
import { SidebarSkeletonTheme } from "@desktop/components/sidebar/skeleton-theme";
import { useAccount } from "@desktop/hooks/queries/use-account";
import { useVaultList } from "@desktop/hooks/queries/use-vault-list";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useNewVault } from "@desktop/hooks/use-new-vault";
import { Link, useParams, useRouterState } from "@tanstack/react-router";
import {
  ChevronRightIcon,
  ChevronsUpDownIcon,
  CloudIcon,
  HouseIcon,
  LayoutGridIcon,
  PlusIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
  UserRoundIcon,
} from "lucide-react";
import { useEffect, useRef } from "react";

const navLink =
  "flex h-10 compact:h-8 w-full shrink-0 items-center gap-3 rounded-[10px] px-3 text-sm font-medium text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground [&>svg]:size-[1.125rem] [&>svg]:shrink-0 [&>svg]:stroke-[1.8]";

const activeLink =
  "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground font-semibold";

export function Sidebar() {
  const { accountId, isLocalAccount } = useAccountId();
  const { data: account } = useAccount();
  const { data: vaults } = useVaultList();
  const { vaultId } = useParams({ strict: false });
  const { t } = useAppTranslation("sidebar");
  const createVault = useNewVault();
  const { open } = useSidebar();
  const section = useRouterState({
    select: ({ matches }) => {
      const current = matches.at(-1)?.routeId;
      if (current === "/$accountId/$vaultId/policies") return "policies";
      if (current === "/$accountId/$vaultId/settings") return "settings";
      return "overview";
    },
  });
  if (!accountId) return null;

  return (
    <SidebarSkeletonTheme>
      <SidebarContainer variant="inset" className="p-0" inert={!open}>
        <button
          type="button"
          className="sr-only focus:not-sr-only focus:absolute focus:inset-x-4 focus:top-4 focus:z-10 focus:rounded-lg focus:bg-background focus:p-3 focus:text-sm focus:shadow-md"
          onClick={() => document.getElementById("desktop-content")?.focus()}
        >
          {t("links.skip")}
        </button>
        <SidebarHeader className="px-4 pb-0 pt-0 compact:gap-1">
          <Link
            to="/$accountId"
            from="/$accountId"
            aria-label={t("links.home")}
            activeOptions={{ exact: true, includeSearch: false }}
            className="flex h-[clamp(3.75rem,10vh,5.25rem)] w-fit items-center px-3 compact:h-12"
          >
            <Logo className="h-[1.25rem]" />
          </Link>
          <nav aria-label={t("links.main")} className="flex flex-col gap-0.5">
            <Link
              to="/$accountId"
              from="/$accountId"
              activeOptions={{ exact: true, includeSearch: false }}
              activeProps={{ className: cn(navLink, activeLink) }}
              inactiveProps={{ className: navLink }}
            >
              <HouseIcon />
              {t("links.home")}
            </Link>
            <Link
              to="/$accountId/cloudblink"
              from="/$accountId"
              activeProps={{ className: cn(navLink, activeLink) }}
              inactiveProps={{ className: navLink }}
            >
              <CloudIcon />
              {t("links.cloudblink")}
            </Link>
            <Link
              to="/$accountId/account"
              from="/$accountId"
              activeProps={{ className: cn(navLink, activeLink) }}
              inactiveProps={{ className: navLink }}
            >
              <UserRoundIcon />
              {t("links.account")}
            </Link>
          </nav>
          <div className="text-muted-foreground mt-[clamp(0rem,5vh-1.6rem,1rem)] flex items-center justify-between pl-3 pr-1.5">
            <h2 className="text-xs font-semibold tracking-normal">
              {t("vaults")}
            </h2>
            {vaults?.length ? (
              <Button
                variant="ghost"
                size="icon-sm"
                className="hover:text-foreground size-7"
                title={t("vaultMenu.createVault")}
                aria-label={t("vaultMenu.createVault")}
                onClick={createVault}
              >
                <PlusIcon />
              </Button>
            ) : null}
          </div>
        </SidebarHeader>
        <SidebarContent className="px-4 py-1 [scrollbar-width:thin]">
          <nav aria-label={t("vaults")}>
            <SidebarMenu className="gap-0.5">
              {vaults?.map((vault) => (
                <VaultLink
                  key={vault.id}
                  vault={vault}
                  selected={vault.id === vaultId}
                  section={section}
                />
              ))}
            </SidebarMenu>
            {vaults?.length === 0 && (
              <button
                type="button"
                className={cn(navLink, "text-muted-foreground")}
                onClick={createVault}
              >
                <PlusIcon />
                {t("vaultMenu.createVault")}
              </button>
            )}
          </nav>
        </SidebarContent>
        <SidebarFooter className="gap-3 px-4 pb-4 compact:gap-1 compact:pb-2 compact:pt-1">
          <SidebarAlerts />
          <AccountSelectDropdown>
            <SidebarMenuButton
              size="lg"
              className="ph-no-capture h-13 justify-between gap-2 compact:h-10"
            >
              <AccountPreview account={account} local={!!isLocalAccount} />
              <ChevronsUpDownIcon className="text-muted-foreground" />
            </SidebarMenuButton>
          </AccountSelectDropdown>
        </SidebarFooter>
      </SidebarContainer>
    </SidebarSkeletonTheme>
  );
}

function VaultLink({
  vault,
  selected,
  section,
}: {
  vault: ZVaultType;
  selected: boolean;
  section: "overview" | "policies" | "settings";
}) {
  const { t } = useAppTranslation("sidebar.links");
  const ProviderIcon =
    providerIcons[resolveStorageProviderType(vault.provider)];
  const current = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (selected) current.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  return (
    <SidebarMenuItem ref={current}>
      <Link
        to="/$accountId/$vaultId"
        from="/$accountId"
        params={{ vaultId: vault.id }}
        className={cn(
          navLink,
          "ph-no-capture gap-2.5 pr-2",
          selected && "text-foreground font-semibold",
        )}
        activeOptions={{ exact: true, includeSearch: false }}
        title={vault.name}
      >
        <ProviderIcon className="size-5!" />
        <span className="ph-no-capture min-w-0 flex-1 truncate">
          {vault.name}
        </span>
        <ChevronRightIcon
          className={cn(
            "text-muted-foreground size-3.5! transition-transform",
            selected && "rotate-90",
          )}
        />
      </Link>
      {selected && (
        <div className="ml-[1.3rem] my-1 grid gap-0.5 border-l border-input pl-3">
          {(
            [
              ["/$accountId/$vaultId", "overview", LayoutGridIcon],
              [
                "/$accountId/$vaultId/policies",
                "policies",
                SlidersHorizontalIcon,
              ],
              ["/$accountId/$vaultId/settings", "settings", SettingsIcon],
            ] as const
          ).map(([to, label, Icon]) => {
            const active = label === section;
            return (
              <Link
                key={label}
                to={to}
                from="/$accountId/$vaultId"
                activeOptions={{ exact: true, includeSearch: false }}
                aria-current={active ? "page" : undefined}
                className={cn(
                  navLink,
                  "h-9 compact:h-7.5 gap-2.5 text-[13px] [&>svg]:size-4",
                  active && activeLink,
                )}
              >
                <Icon />
                {t(label)}
              </Link>
            );
          })}
        </div>
      )}
    </SidebarMenuItem>
  );
}

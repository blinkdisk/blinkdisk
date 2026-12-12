import { Devtools } from "@blinkdisk/components/devtools";
import { useThemeListener } from "@blinkdisk/hooks/use-theme-listener";
import { SidebarProvider } from "@blinkdisk/ui/sidebar";
import { SkeletonTheme } from "@blinkdisk/ui/skeleton";
import { Toaster } from "@blinkdisk/ui/toast";
import { TooltipProvider } from "@blinkdisk/ui/tooltip";
import { I18nextProvider } from "@blinkdisk/utils/i18n";
import { AuthListener } from "@desktop/components/auth-listener";
import { AuthDialog } from "@desktop/components/dialogs/auth";
import { SelectAccountDialog } from "@desktop/components/dialogs/select-account";
import { UpdateDialog } from "@desktop/components/dialogs/update";
import { useStorageListener } from "@desktop/hooks/use-app-storage";
import { useDeeplinkListener } from "@desktop/hooks/use-deeplink-listener";
import { useShortcutListener } from "@desktop/hooks/use-shortcut-listener";
import { useTheme } from "@desktop/hooks/use-theme";
import { useUpdateListener } from "@desktop/hooks/use-update-listener";
import { i18n } from "@desktop/i18n";
import { desktopAnalytics } from "@desktop/lib/analytics";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, Outlet, useRouter } from "@tanstack/react-router";
import { PostHogProvider } from "posthog-js/react";
import { useMemo } from "react";

import "react-loading-skeleton/dist/skeleton.css";

export const queryClient = new QueryClient();

export const Route = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  const theme = useTheme();
  const router = useRouter();
  const analytics = useMemo(
    () => desktopAnalytics(() => router.state.matches.at(-1)?.fullPath ?? "/"),
    [router],
  );

  useThemeListener(theme);
  useShortcutListener();
  useDeeplinkListener();
  useStorageListener();
  useUpdateListener();

  return (
    <I18nextProvider i18n={i18n}>
      <TooltipProvider>
        <SidebarProvider
          style={
            {
              "--sidebar-width": "clamp(13.75rem, 20vw, 16rem)",
            } as React.CSSProperties
          }
        >
          <PostHogProvider
            apiKey={process.env.POSTHOG_KEY || ""}
            options={analytics}
          >
            <QueryClientProvider client={queryClient}>
              <Devtools />
              <SkeletonTheme dark={theme.dark}>
                <Outlet />
                <Toaster
                  className="toaster group ph-no-capture ph-mask"
                  theme={theme.dark ? "dark" : "light"}
                  dark={theme.dark}
                />
                <AuthDialog />
                <SelectAccountDialog />
                <AuthListener />
                <UpdateDialog />
              </SkeletonTheme>
            </QueryClientProvider>
          </PostHogProvider>
        </SidebarProvider>
      </TooltipProvider>
    </I18nextProvider>
  );
}

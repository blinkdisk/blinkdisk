import { Store, useStore } from "@tanstack/react-store";
import { usePostHog } from "posthog-js/react";
import { useCallback } from "react";

type AuthPage = NonNullable<Parameters<typeof window.electron.auth.open>[0]>;
type AuthIntent = "cloudblink" | "onboarding-cloudblink" | "cloudblink-import";

const store = new Store<{
  isOpen: boolean;
  dismissed: boolean;
  browserFailed: boolean;
  page: AuthPage;
  intent?: AuthIntent;
}>({
  isOpen: false,
  dismissed: false,
  browserFailed: false,
  page: "register",
});

let authAttempt = 0;

export function useAuthDialog() {
  const { isOpen, browserFailed, page, intent } = useStore(store);
  const posthog = usePostHog();

  const setIsOpen = useCallback((to: boolean) => {
    store.setState((state) => ({
      ...state,
      isOpen: to,
      dismissed: !to && (state.isOpen || state.dismissed),
      browserFailed: to ? state.browserFailed : false,
      intent: to ? state.intent : undefined,
    }));
  }, []);

  const finishAuth = useCallback(() => {
    const { intent, dismissed } = store.state;
    if (dismissed) return "dismissed";
    store.setState((state) => ({
      ...state,
      isOpen: false,
      browserFailed: false,
      intent: undefined,
    }));
    return intent;
  }, []);

  async function openAuthDialog(
    page: AuthPage = "register",
    intent?: AuthIntent,
  ) {
    const attempt = ++authAttempt;
    store.setState((state) => ({
      isOpen: true,
      dismissed: false,
      browserFailed: false,
      page,
      intent:
        intent ??
        (state.isOpen && state.page === page ? state.intent : undefined),
    }));

    try {
      await window.electron.auth.open(page);
    } catch (error) {
      console.error("Failed to open sign-in browser", error);
      if (attempt === authAttempt) {
        store.setState((state) =>
          state.isOpen ? { ...state, browserFailed: true } : state,
        );
      }
      posthog.capture("auth_open_failed");
    }
  }

  return {
    isOpen,
    intent,
    browserFailed,
    page,
    finishAuth,
    setIsOpen,
    openAuthDialog,
  };
}

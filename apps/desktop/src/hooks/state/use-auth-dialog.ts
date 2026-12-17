import { Store, useStore } from "@tanstack/react-store";
import { usePostHog } from "posthog-js/react";
import { useCallback } from "react";

type AuthPage = NonNullable<Parameters<typeof window.electron.auth.open>[0]>;
type AuthIntent =
  | "cloudblink"
  | "onboarding-cloudblink"
  | "cloudblink-import"
  | "reconnect";

const store = new Store<{
  isOpen: boolean;
  attemptId?: string;
  browserFailed: boolean;
  page: AuthPage;
  intent?: AuthIntent;
}>({
  isOpen: false,
  browserFailed: false,
  page: "register",
});

export function useAuthDialog() {
  const { isOpen, browserFailed, page, intent } = useStore(store);
  const posthog = usePostHog();

  const setIsOpen = useCallback((to: boolean) => {
    if (!to && store.state.attemptId)
      window.electron.auth.dismiss(store.state.attemptId);
    store.setState((state) => ({
      ...state,
      isOpen: to,
      attemptId: to ? state.attemptId : undefined,
      browserFailed: to ? state.browserFailed : false,
      intent: to ? state.intent : undefined,
    }));
  }, []);

  const finishAuth = useCallback((attemptId: string) => {
    const { intent } = store.state;
    if (!attemptId || attemptId !== store.state.attemptId) return "dismissed";
    store.setState((state) => ({
      ...state,
      isOpen: false,
      attemptId: undefined,
      browserFailed: false,
      intent: undefined,
    }));
    return intent;
  }, []);

  async function openAuthDialog(
    page: AuthPage = "register",
    intent?: AuthIntent,
  ) {
    const attemptId = crypto.randomUUID();
    store.setState((state) => ({
      isOpen: true,
      attemptId,
      browserFailed: false,
      page,
      intent:
        intent ??
        (state.isOpen && state.page === page ? state.intent : undefined),
    }));

    try {
      await window.electron.auth.open(page, attemptId);
    } catch {
      console.error("Failed to open sign-in browser");
      if (attemptId === store.state.attemptId) {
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

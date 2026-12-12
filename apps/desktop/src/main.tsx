import "./styles.css";

import { DefaultErrorPage } from "@blinkdisk/components/errors/default";
import { NotFoundPage } from "@blinkdisk/components/errors/not-found";
import { sentryPrivacy } from "@blinkdisk/electron/sentry-privacy";
import { routeTree } from "@desktop/routeTree.gen";
import { init } from "@sentry/electron/renderer";
import {
  reactErrorHandler,
  init as reactInit,
  tanstackRouterBrowserTracingIntegration,
} from "@sentry/react";
import {
  createHashHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

export const history = createHashHistory();

const router = createRouter({
  history,
  routeTree,
  defaultErrorComponent: DefaultErrorPage,
  defaultNotFoundComponent: NotFoundPage,
});

init(
  {
    ...sentryPrivacy,
    dsn: process.env.SENTRY_DESKTOP_DSN,
    integrations: [tanstackRouterBrowserTracingIntegration(router)],
  },
  reactInit,
);

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element not found");

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement, {
    onUncaughtError: reactErrorHandler(console.error),
    onCaughtError: reactErrorHandler(console.error),
    onRecoverableError: reactErrorHandler(console.error),
  });

  root.render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}

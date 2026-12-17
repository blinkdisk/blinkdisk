import "./styles.css";

import {
  reactErrorHandler,
  init as reactInit,
  tanstackRouterBrowserTracingIntegration,
} from "@sentry/react";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { ErrorPage } from "@web/components/error-page";
import { routeTree } from "@web/routeTree.gen";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

const router = createRouter({
  routeTree,
  defaultErrorComponent: () => <ErrorPage reason="default" />,
  defaultNotFoundComponent: () => <ErrorPage reason="not-found" />,
});

reactInit({
  dsn: process.env.SENTRY_WEB_DSN,
  integrations: [tanstackRouterBrowserTracingIntegration(router)],
  enabled: process.env.NODE_ENV !== "development",
});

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

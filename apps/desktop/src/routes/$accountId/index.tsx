import { AccountHome } from "@desktop/components/accounts/home";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/$accountId/")({
  component: AccountHome,
});

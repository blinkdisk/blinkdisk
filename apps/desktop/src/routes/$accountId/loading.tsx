import { Loader } from "@blinkdisk/ui/loader";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/$accountId/loading")({
  component: RouteComponent,
});

// This page is used to show a loading state while
// the user is switching accounts, to prevent
// account-specific queries from throwing errors.
function RouteComponent() {
  return (
    <div
      className="grid flex-1 place-items-center text-muted-foreground"
      aria-busy="true"
    >
      <Loader big />
    </div>
  );
}

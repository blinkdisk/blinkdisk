import type { CoreBackupItem } from "@desktop/hooks/queries/core/use-backup-list";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { useVaultHistory } from "@desktop/hooks/queries/core/use-vault-history";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: "local", vaultId: "drive" }),
}));

const source = {
  id: "documents",
  status: "IDLE",
  lastSnapshot: { id: "interrupted", incomplete: "canceled" },
} as CoreSourceItem;

function renderHistory(backups: CoreBackupItem[]) {
  const client = new QueryClient();
  client.setQueryData(
    ["local", "backup", "list", "drive", source.id, "interrupted"],
    backups,
  );
  let history!: ReturnType<typeof useVaultHistory>;
  function Probe() {
    history = useVaultHistory([source], {
      totalSize: 0,
      fileCount: 0,
      directoryCount: 0,
    });
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
  client.clear();
  return history;
}

describe("vault history after an interruption", () => {
  const interrupted = {
    id: "interrupted",
    incomplete: "canceled",
    endTime: new Date().toISOString(),
  } as CoreBackupItem;

  it("keeps earlier saved versions in the chart", () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const saved = {
      id: "older",
      endTime: yesterday.toISOString(),
      summary: { size: 800, files: 2, symlinks: 1, dirs: 1 },
    } as CoreBackupItem;
    const history = renderHistory([interrupted, saved]);
    expect(history?.fileCount.at(-2)).toBe(3);
    expect(history?.totalSize?.at(-2)).toBe(800);
  });

  it("omits a trend for an interrupted first attempt", () => {
    expect(renderHistory([interrupted])).toBeNull();
  });
});

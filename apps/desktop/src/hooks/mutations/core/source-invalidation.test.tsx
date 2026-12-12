import { useActivateSourceDraftPolicy } from "@desktop/hooks/mutations/core/use-activate-source-draft-policy";
import { useCancelBackup } from "@desktop/hooks/mutations/core/use-cancel-backup";
import { useCancelTask } from "@desktop/hooks/mutations/core/use-cancel-task";
import { useCreateSource } from "@desktop/hooks/mutations/core/use-create-source";
import { useCreateSourceDraftPolicy } from "@desktop/hooks/mutations/core/use-create-source-draft-policy";
import { useDeletePolicy } from "@desktop/hooks/mutations/core/use-delete-policy";
import { useDeleteSource } from "@desktop/hooks/mutations/core/use-delete-source";
import { useStartBackup } from "@desktop/hooks/mutations/core/use-start-backup";
import { useUpdatePolicy } from "@desktop/hooks/mutations/core/use-update-policy";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { emptyPolicy } from "@desktop/lib/policy";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const core = vi.hoisted(() => ({
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@desktop/lib/vault", () => ({ vaultApi: () => core }));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({
    accountId: "personal",
    vaultId: "drive",
    sourceId: "alex@pc:/notes",
  }),
  useNavigate: () => vi.fn(),
}));
vi.mock("@desktop/hooks/queries/use-space", () => ({ useSpace: () => ({}) }));
vi.mock("@desktop/hooks/queries/use-vault", () => ({ useVault: () => ({}) }));
vi.mock("@desktop/hooks/use-local-profile", () => ({
  useLocalProfile: () => ({ localHostName: "pc", localUserName: "alex" }),
}));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture: vi.fn() }),
}));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));

const file = { name: "Notes", path: "/notes", type: "file" } as const;
const draft = { ...file, hostName: "pc", userName: "alex" };
const target = { ...draft, kind: "SOURCE" } as const;

function useWrites() {
  const { queryKeys: keys } = useQueryKey();
  const start = useStartBackup();
  const cancel = useCancelBackup();
  const cancelTask = useCancelTask();
  const create = useCreateSource({ onSuccess: vi.fn() });
  const remove = useDeleteSource({});
  const createDraft = useCreateSourceDraftPolicy();
  const activate = useActivateSourceDraftPolicy({
    target: { ...draft, kind: "DRAFT_SOURCE" },
  });
  const updatePolicy = useUpdatePolicy({ target });
  const deletePolicy = useDeletePolicy({ target });
  return {
    keys,
    start: () => start.mutateAsync({ path: file.path }),
    cancel: () => cancel.mutateAsync({ taskId: "backup" }),
    cancelTask: () => cancelTask.mutateAsync({ taskId: "backup" }),
    create: () => create.mutateAsync({ ...file, size: 12 }),
    remove: () => remove.mutateAsync({ path: file.path }),
    createDraft: () => createDraft.mutateAsync(draft),
    activate: () => activate.mutateAsync({ policy: emptyPolicy }),
    updatePolicy: () => updatePolicy.mutateAsync(emptyPolicy),
    deletePolicy: () => deletePolicy.mutateAsync(),
  };
}

describe("source cache updates", () => {
  let client: QueryClient;
  let writes: ReturnType<typeof useWrites>;
  let lists: unknown[][];
  let policies: unknown[][];
  let untouched: unknown[][];

  beforeEach(() => {
    vi.resetAllMocks();
    client = new QueryClient();
    function Probe() {
      writes = useWrites();
      return null;
    }
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );

    const { source, policy } = writes.keys;
    lists = [
      [
        ...source.list("drive", { deviceName: "pc", userName: "alex" }),
        "without-drafts",
      ],
      [
        ...source.list("drive", { deviceName: "other", userName: "sam" }),
        "without-drafts",
      ],
      [...source.list("drive", "unfiltered"), "without-drafts"],
      [...source.list("drive", "unfiltered"), "with-drafts"],
      source.health("drive"),
    ];
    policies = [policy.tree("drive"), policy.target("drive", "GLOBAL")];
    untouched = [
      source.restores("drive", "notes"),
      source.size("drive", "task"),
      source.health("archive"),
      [...source.list("archive", "unfiltered"), "without-drafts"],
      policy.tree("archive"),
      policy.target("archive", "GLOBAL"),
      ...[...lists, ...policies].map((key) => ["work", ...key.slice(1)]),
    ];
    for (const key of [...lists, ...policies, ...untouched])
      client.setQueryData(key, {});
  });

  afterEach(() => client.clear());

  function expectInvalidated(keys: unknown[][], expected: boolean) {
    for (const key of keys)
      expect(
        client.getQueryState(key)?.isInvalidated,
        JSON.stringify(key),
      ).toBe(expected);
  }

  it.each([
    "start",
    "cancel",
    "cancelTask",
  ] as const)("refreshes Overview, profiles and Home for %s", async (action) => {
    await writes[action]();
    expectInvalidated(lists, true);
    expectInvalidated([...policies, ...untouched], false);
  });

  it.each([
    "create",
    "remove",
    "createDraft",
    "activate",
    "updatePolicy",
    "deletePolicy",
  ] as const)("refreshes only the submitted vault's lists, health and policies for %s", async (action) => {
    await writes[action]();
    expectInvalidated([...lists, ...policies], true);
    expectInvalidated(untouched, false);
  });

  it("refreshes successfully added sources even if cleaning up their draft fails", async () => {
    core.delete.mockRejectedValueOnce(new Error("draft still exists"));
    await expect(writes.activate()).rejects.toThrow("draft still exists");
    expectInvalidated([...lists, ...policies], true);
    expectInvalidated(untouched, false);
  });

  it("does not invalidate any data if the source was never created", async () => {
    core.post.mockRejectedValueOnce(new Error("unavailable"));
    await expect(writes.activate()).rejects.toThrow("unavailable");
    expectInvalidated([...lists, ...policies, ...untouched], false);
  });
});

import { showErrorToast } from "@blinkdisk/utils/error-toast";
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
import { convertPolicyToCore, emptyPolicy } from "@desktop/lib/policy";
import type { PolicyTreePolicy } from "@desktop/lib/policy-target";
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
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
const draftTarget = { ...draft, kind: "DRAFT_SOURCE" } as const;
const params = { host: "pc", userName: "alex", path: file.path };
const edited = {
  ...emptyPolicy,
  name: "Notes",
  initialSourceType: file.type,
  files: { exclusions: [{ rule: "*.tmp" }] },
};

function useWrites() {
  const { queryKeys: keys } = useQueryKey();
  const start = useStartBackup();
  const cancel = useCancelBackup();
  const cancelTask = useCancelTask();
  const create = useCreateSource({ onSuccess: vi.fn() });
  const remove = useDeleteSource({});
  const createDraft = useCreateSourceDraftPolicy();
  const activate = useActivateSourceDraftPolicy({ target: draftTarget });
  const remote = useActivateSourceDraftPolicy({
    target: { ...draftTarget, hostName: "another-pc" },
  });
  const otherUser = useActivateSourceDraftPolicy({
    target: { ...draftTarget, userName: "other-user" },
  });
  const editDraft = useUpdatePolicy({ target: draftTarget });
  const updatePolicy = useUpdatePolicy({ target });
  const deletePolicy = useDeletePolicy({ target });
  const discard = useDeletePolicy({ target: draftTarget });
  return {
    keys,
    start: () => start.mutateAsync({ path: file.path }),
    cancel: () => cancel.mutateAsync({ taskId: "backup" }),
    cancelTask: () => cancelTask.mutateAsync({ taskId: "backup" }),
    create: () => create.mutateAsync({ ...file, size: 12 }),
    remove: () => remove.mutateAsync({ path: file.path }),
    createDraft: () => createDraft.mutateAsync(draft),
    editDraft: () => editDraft.mutateAsync(edited),
    activate: () => activate.mutateAsync({ policy: edited }),
    remote,
    otherUser,
    updatePolicy: () => updatePolicy.mutateAsync(emptyPolicy),
    deletePolicy: () => deletePolicy.mutateAsync(),
    discard: () => discard.mutateAsync(),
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
      source.list("drive", { deviceName: "pc", userName: "alex" }),
      source.list("drive", { deviceName: "other", userName: "sam" }),
      source.list("drive", "unfiltered"),
      source.health("drive"),
    ];
    policies = [policy.tree("drive"), policy.target("drive", "GLOBAL")];
    untouched = [
      writes.keys.restores,
      source.size("drive", "task"),
      source.health("archive"),
      source.list("archive", "unfiltered"),
      policy.tree("archive"),
      policy.target("archive", "GLOBAL"),
      ...[...lists, ...policies].map((key) => ["work", ...key.slice(1)]),
    ];
    for (const key of [...lists, ...policies, ...untouched])
      client.setQueryData(key, {});
    client.setQueryData(policy.tree("drive"), []);
  });

  afterEach(() => client.clear());

  function expectInvalidated(keys: unknown[][], expected: boolean) {
    for (const key of keys)
      expect(
        client.getQueryState(key)?.isInvalidated,
        JSON.stringify(key),
      ).toBe(expected);
  }

  function observeTree(policies: PolicyTreePolicy[]) {
    const queryFn = vi.fn(async () => policies);
    const observer = new QueryObserver(client, {
      queryKey: writes.keys.policy.tree("drive"),
      queryFn,
      staleTime: Infinity,
      retry: false,
    });
    onTestFinished(observer.subscribe(() => {}));
    return queryFn;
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
    "editDraft",
    "activate",
    "updatePolicy",
    "deletePolicy",
  ] as const)("refreshes only the submitted vault's lists, health and policies for %s", async (action) => {
    await writes[action]();
    expectInvalidated([...lists, ...policies], true);
    expectInvalidated(untouched, false);
  });

  it("restarts uncached source, health and policy reads after an update", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const affected = [...lists, ...policies];
    const reads = affected.map((queryKey) => {
      client.removeQueries({ queryKey });
      const queryFn = vi
        .fn(async () => "fresh")
        .mockImplementationOnce(async () => {
          await pending;
          return "stale";
        });
      const observer = new QueryObserver(client, { queryKey, queryFn });
      onTestFinished(observer.subscribe(() => {}));
      return queryFn;
    });
    expect(client.isFetching()).toBe(affected.length);

    const update = writes.updatePolicy();
    try {
      await vi.waitFor(() => {
        for (const read of reads) expect(read).toHaveBeenCalledTimes(2);
      });
    } finally {
      finish();
      await update;
    }
    for (const key of affected) expect(client.getQueryData(key)).toBe("fresh");
    expectInvalidated(untouched, false);
  });

  it.each([
    "create",
    "createDraft",
  ] as const)("preserves actionable errors for %s", async (action) => {
    const error = new Error("This drive is read-only");
    core.post.mockRejectedValueOnce(error);
    await expect(writes[action]()).rejects.toBe(error);
    expect(showErrorToast).toHaveBeenCalledExactlyOnceWith(error);
  });

  it("creates and edits only a draft without registering a source or writing a normal policy", async () => {
    await writes.createDraft();
    expect(core.post).toHaveBeenCalledExactlyOnceWith(
      "/api/v1/policy/draft",
      expect.objectContaining({
        name: file.name,
        initialSourceType: file.type,
      }),
      { params },
    );
    expect(core.put).not.toHaveBeenCalled();
    await writes.editDraft();
    expect(core.put).toHaveBeenCalledExactlyOnceWith(
      "/api/v1/policy/draft",
      convertPolicyToCore(edited),
      { params },
    );
  });

  it("activates only on explicit confirmation with the latest settings in a single request", async () => {
    await writes.activate();
    expect(core.post).toHaveBeenCalledExactlyOnceWith(
      "/api/v1/policy/draft/activate",
      convertPolicyToCore(edited),
      { params },
    );
    expect(core.delete).not.toHaveBeenCalled();
    expect(core.put).not.toHaveBeenCalled();
  });

  it("prevents activation for another device or another user even if forced", async () => {
    for (const draft of [writes.remote, writes.otherUser]) {
      expect(draft.canActivate).toBe(false);
      await expect(
        draft.mutateAsync({ policy: edited, force: true }),
      ).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    }
    expect(core.post).not.toHaveBeenCalled();
    expect(core.delete).not.toHaveBeenCalled();
    expectInvalidated([...lists, ...policies, ...untouched], false);
  });

  it("only discards the draft, even if an active source has the same path", async () => {
    const treeKey = writes.keys.policy.tree("drive");
    const active = { target: params };
    client.setQueryData(treeKey, [active, { target: params, draft: true }]);
    const refresh = observeTree([active]);
    await writes.discard();
    expect(core.delete).toHaveBeenCalledExactlyOnceWith(
      "/api/v1/policy/draft",
      {
        params,
      },
    );
    expect(refresh).toHaveBeenCalledOnce();
    expect(client.getQueryData(treeKey)).toEqual([active]);
    expectInvalidated(
      [...lists, writes.keys.policy.target("drive", "GLOBAL")],
      true,
    );
    expectInvalidated(untouched, false);
  });

  it.each([
    "discard",
    "activate",
  ] as const)("keeps the editor mounted until navigation after %s", async (action) => {
    observeTree([]);
    const queryKey = writes.keys.policy.target(
      "drive",
      "DRAFT_SOURCE:pc:alex:/notes",
    );
    const queryFn = vi.fn(async () => null);
    client.setQueryData(queryKey, edited);
    const observer = new QueryObserver(client, {
      queryKey,
      queryFn,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => {});
    try {
      await writes[action]();
      expect(queryFn).not.toHaveBeenCalled();
      expectInvalidated([queryKey], true);
    } finally {
      unsubscribe();
    }
  });

  it("does not report success when the policy list still contains the draft", async () => {
    observeTree([{ target: params, draft: true }]);
    await expect(writes.discard()).rejects.toMatchObject({
      code: "DRAFT_DISCARD_UNCONFIRMED",
    });
  });

  it.each([
    "missing",
    "inactive",
    "failed",
  ])("does not confirm a discard against a %s policy tree", async (state) => {
    const queryKey = writes.keys.policy.tree("drive");
    if (state === "missing") client.removeQueries({ queryKey });
    if (state === "failed")
      observeTree([]).mockRejectedValueOnce(new Error("offline"));

    await expect(writes.discard()).rejects.toMatchObject({
      code: "DRAFT_DISCARD_UNCONFIRMED",
    });
  });

  it("does not invalidate any data if the source was never created", async () => {
    core.post.mockRejectedValueOnce(new Error("unavailable"));
    await expect(writes.activate()).rejects.toThrow("unavailable");
    expectInvalidated([...lists, ...policies, ...untouched], false);
  });
});

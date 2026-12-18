import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { CreateSourceDialog } from "@desktop/components/dialogs/create-source";
import type { useCreateSourceForm } from "@desktop/hooks/forms/use-create-source-form";
import { useCreateSourceDialog } from "@desktop/hooks/state/use-create-source-dialog";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const core = vi.hoisted(() => ({
  post: vi.fn(),
  put: vi.fn(),
  navigate: vi.fn(),
  capture: vi.fn(),
}));
const first = { name: "Notes", path: "/notes", type: "file" } as const;
const second = {
  name: "Private",
  path: "/private",
  type: "directory",
} as const;
let form: ReturnType<typeof useCreateSourceForm>;

vi.mock("@desktop/lib/vault", () => ({ vaultApi: () => core }));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: "local", vaultId: "drive" }),
  useNavigate: () => core.navigate,
}));
vi.mock("@desktop/hooks/queries/use-space", () => ({ useSpace: () => ({}) }));
vi.mock("@desktop/hooks/queries/use-vault", () => ({
  useVault: () => ({ data: { name: "Backups" } }),
}));
vi.mock("@desktop/hooks/use-local-profile", () => ({
  useLocalProfile: () => ({ localHostName: "pc", localUserName: "alex" }),
}));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture: core.capture }),
}));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    t: (key: string, values = {}) => [key, ...Object.values(values)].join(" "),
  }),
}));
vi.mock("@desktop/components/artwork", () => ({ Artwork: () => null }));
vi.mock("@desktop/components/dialogs/create-source/exceeding-alert", () => ({
  ExceedingAlert: () => null,
}));
vi.mock("@desktop/components/dialogs/create-source/general", () => ({
  CreateSourceGeneral: (props: { form: typeof form }) => {
    form = props.form;
    return null;
  },
}));
vi.mock("@blinkdisk/ui/dialog", () => {
  const pass = ({ children }: PropsWithChildren) => children;
  return {
    Dialog: pass,
    DialogContent: ({
      children,
      className,
    }: PropsWithChildren<{ className: string }>) => (
      <div className={className}>{children}</div>
    ),
    DialogHeader: pass,
    DialogTitle: pass,
    DialogDescription: pass,
  };
});

describe("reviewing dropped sources", () => {
  let client: QueryClient;
  let dialog: ReturnType<typeof useCreateSourceDialog>;
  function Probe() {
    dialog = useCreateSourceDialog();
    return <CreateSourceDialog />;
  }
  function render() {
    return renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  }
  beforeEach(() => {
    vi.resetAllMocks();
    client = new QueryClient();
    render();
  });
  afterEach(() => {
    dialog.reset();
    client.clear();
  });

  it("adds each item independently, clears edited fields and stays in the vault", async () => {
    dialog.openCreateSource([first, second]);
    const markup = render();
    expect(markup).not.toContain("ph-no-capture");
    expect(markup.match(/ph-mask/g)).toHaveLength(1);
    expect(markup).toContain(
      '<span class="ph-mask">batch.destination Backups</span>',
    );
    expect(markup).toContain("batch.progress 1 2");
    expect(markup).toContain("batch.skip");
    expect(markup).toContain("batch.cancel");
    form.setFieldValue("name", "Edited");
    form.setFieldValue("emoji", "🧩");
    await form.handleSubmit("CREATE");
    expect(core.post).toHaveBeenCalledTimes(1);
    expect(core.capture).toHaveBeenCalledExactlyOnceWith("source_add", {
      vaultId: "drive",
    });
    expect(render()).toContain("batch.progress 2 2");
    expect(form.state.values).toEqual(second);
    await form.handleSubmit("CREATE");
    render();
    expect(dialog.isOpen).toBe(false);
    expect(core.post).toHaveBeenCalledTimes(2);
    expect(core.navigate).not.toHaveBeenCalled();
  });

  it("keeps single-drop navigation and suppresses batch controls", async () => {
    dialog.openCreateSource(first);
    expect(render()).not.toContain("batch.skip");
    await form.handleSubmit("CREATE");
    expect(core.navigate).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "/$accountId/$vaultId/$sourceId",
      }),
    );
  });

  it("retains a failed item for retry or skip and keeps paths out of errors", async () => {
    core.post.mockRejectedValueOnce(new Error("/private/notes"));
    dialog.openCreateSource([first, second]);
    render();
    await expect(form.handleSubmit("CREATE")).rejects.toThrow();
    expect(JSON.stringify(vi.mocked(showErrorToast).mock.calls)).not.toContain(
      "private",
    );
    expect(dialog.isCurrent()).toBe(true);
    dialog.advance();
    render();
    expect(dialog.defaultValues).toEqual(second);
    expect(core.post).toHaveBeenCalledTimes(1);
  });

  it("continues after the matching policy setup only", async () => {
    dialog.openCreateSource([first, second]);
    render();
    await form.handleSubmit("POLICY");
    expect(render()).toContain("remaining 1");
    const draft = dialog.waitingFor;
    if (!draft) throw new Error("Missing draft");
    dialog.resumeDraft({ ...draft, path: "/different" });
    render();
    expect(dialog.isOpen).toBe(false);
    dialog.resumeDraft(draft);
    expect(render()).toContain("batch.progress 2 2");
    expect(core.post).toHaveBeenCalledExactlyOnceWith(
      "/api/v1/policy/draft",
      expect.objectContaining({
        name: first.name,
        initialSourceType: first.type,
      }),
      { params: { host: "pc", userName: "alex", path: first.path } },
    );
    expect(core.put).not.toHaveBeenCalled();
    expect(core.capture).not.toHaveBeenCalled();
  });

  it("ignores delayed completion and closing animations after a new review starts", async () => {
    let finish = () => {};
    core.post.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    dialog.openCreateSource(first);
    render();
    const previous = dialog;
    const save = form.handleSubmit("CREATE");
    await vi.waitFor(() => expect(core.post).toHaveBeenCalledOnce());
    previous.close();
    previous.openCreateSource([first, second]);
    render();
    previous.onClosed();
    finish();
    await save;
    expect(dialog.isCurrent()).toBe(true);
    expect(dialog.defaultValues).toEqual(first);
    expect(core.navigate).not.toHaveBeenCalled();
    dialog.close();
    dialog.onClosed();
    render();
    expect(dialog.batch).toBeUndefined();
    expect(dialog.defaultValues).toBeNull();
  });
});

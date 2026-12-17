import { CreateSourceGeneral } from "@desktop/components/dialogs/create-source/general";
import { useCreateSourceForm } from "@desktop/hooks/forms/use-create-source-form";
import { inspectSource } from "@desktop/lib/source-selection";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@desktop/hooks/use-vault-id", () => ({
  useVaultId: () => ({ vaultId: "drive" }),
}));
vi.mock("@desktop/lib/source-selection", () => ({ inspectSource: vi.fn() }));

const selection = { path: "/notes", name: "notes", type: "file" } as const;

function createEditor(dropped = false, pending?: "source" | "draft") {
  const onSubmit = vi.fn();
  const onSubmitInvalid = vi.fn();
  let form!: ReturnType<typeof useCreateSourceForm>;
  const fields: { mount: () => () => void }[] = [];

  function Editor() {
    form = useCreateSourceForm({
      defaultValues: dropped ? selection : undefined,
      onSubmit,
      onSubmitInvalid,
    });
    const AppField = form.AppField;
    form.AppField = (props) => (
      <AppField {...props}>
        {(field) => {
          fields.push(field);
          return null;
        }}
      </AppField>
    );
    return (
      <CreateSourceGeneral
        form={form}
        formElement={null}
        values={form.state.values}
        isCreatingSource={pending === "source"}
        isCreatingDraft={pending === "draft"}
      />
    );
  }
  const markup = renderToStaticMarkup(<Editor />);
  const cleanup = [form.mount(), ...fields.map((field) => field.mount())];
  onTestFinished(() => {
    for (const unmount of cleanup.reverse()) unmount();
  });
  return { form, onSubmit, onSubmitInvalid, markup };
}

describe("add source validation", () => {
  beforeEach(() => {
    vi.mocked(inspectSource).mockReset().mockResolvedValue(selection);
  });

  it.each([
    undefined,
    "source",
    "draft",
  ] as const)("locks the emoji picker only while saving (pending %s)", (pending) => {
    const { markup } = createEditor(true, pending);
    const trigger = markup.match(/<button[^>]*aria-label="change"[^>]*>/)?.[0];
    expect(trigger).toBeDefined();
    expect(trigger?.includes(" disabled=")).toBe(pending !== undefined);
  });

  it("uses the detected source type and only replaces an automatic name", async () => {
    const { form } = createEditor();
    form.setFieldValue("path", selection.path);
    await vi.waitFor(() => expect(form.state.values).toMatchObject(selection));
    form.setFieldValue("name", "My notes");
    form.setFieldValue("path", "/other");
    await vi.waitFor(() =>
      expect(inspectSource).toHaveBeenCalledWith("drive", "/other"),
    );
    expect(form.state.values.name).toBe("My notes");
  });

  it.each([
    "CREATE",
    "POLICY",
    "FORCE",
  ] as const)("rechecks dropped paths before %s to avoid overwriting a policy", async (action) => {
    const { form, onSubmit, onSubmitInvalid } = createEditor(true);
    vi.mocked(inspectSource).mockResolvedValue({ error: "duplicate" });
    await form.handleSubmit(action);
    expect(inspectSource).toHaveBeenCalledWith("drive", selection.path);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onSubmitInvalid).toHaveBeenCalled();
    expect(form.getFieldMeta("path")?.errors).toContainEqual({
      message: "folder:selection.duplicate",
      translated: true,
    });
  });

  it("preserves the submit action when the selection is valid", async () => {
    const { form, onSubmit } = createEditor(true);
    await form.handleSubmit("POLICY");
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        value: selection,
        meta: "POLICY",
      }),
    );
  });

  it("can confirm a storage warning after the first submit rejects", async () => {
    const { form, onSubmit } = createEditor(true);
    onSubmit.mockRejectedValueOnce(new Error("SOURCE_TOO_LARGE"));
    await expect(form.handleSubmit("CREATE")).rejects.toThrow(
      "SOURCE_TOO_LARGE",
    );
    await form.handleSubmit("FORCE");
    expect(inspectSource).toHaveBeenCalledTimes(2);
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({ value: selection, meta: "FORCE" }),
    );
  });

  it("asks the user to select again if a folder has replaced the file", async () => {
    const { form, onSubmit } = createEditor(true);
    vi.mocked(inspectSource).mockResolvedValue({
      ...selection,
      type: "directory",
    });
    await form.handleSubmit("CREATE");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(form.getFieldMeta("path")?.errors).toContainEqual({
      message: "folder:selection.changed",
      translated: true,
    });
  });
});

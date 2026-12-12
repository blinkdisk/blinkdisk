import {
  getPolicyDefinedFieldPath,
  type PolicyForm,
  setPolicyFieldDefined,
  usePolicyForm,
} from "@desktop/hooks/forms/use-policy-form";
import {
  defaultVaultPolicy,
  emptyPolicy,
  getDefinedFields,
} from "@desktop/lib/policy";
import { FieldApi } from "@tanstack/react-form";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  getQueryData: vi.fn(),
  target: { kind: "HOST", hostName: "Studio" },
  hasMergedLists: false,
}));

vi.mock("@desktop/components/policy/context", async () => {
  const { createContext } = await import("react");
  const { defaultVaultPolicy, emptyPolicy, getDefinedFields } = await import(
    "@desktop/lib/policy"
  );
  const defined = { ...emptyPolicy, schedule: { interval: "3600" } };
  return {
    PolicyContext: createContext({
      inherited: true,
      target: mocks.target,
      mutate: mocks.save,
      get policy() {
        const local = mocks.hasMergedLists
          ? {
              ...defined,
              schedule: {
                ...defined.schedule,
                times: [{ hour: 9, minute: 0 }],
              },
              compression: {
                extensionAllowlist: [".log"],
                extensionDenylist: [".zip"],
              },
            }
          : defined;
        return {
          defined: local,
          effective: {
            ...defaultVaultPolicy,
            schedule: {
              ...defaultVaultPolicy.schedule,
              ...local.schedule,
              ...(mocks.hasMergedLists && {
                times: [
                  { hour: 0, minute: 0 },
                  { hour: 9, minute: 0 },
                ],
              }),
            },
            ...(mocks.hasMergedLists && {
              compression: {
                extensionAllowlist: [".ini", ".log"],
                extensionDenylist: [".rar", ".zip"],
              },
            }),
          },
          definedFields: getDefinedFields(local),
        };
      },
    }),
  };
});

vi.mock("@desktop/hooks/use-vault-id", () => ({
  useVaultId: () => ({ vaultId: "work" }),
}));

vi.mock("@desktop/hooks/use-query-key", () => ({
  useQueryKey: () => ({
    queryKeys: {
      policy: { target: (vault: string, id: string) => [vault, id] },
    },
  }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ getQueryData: mocks.getQueryData }),
}));

function createEditor() {
  const onInvalid = vi.fn();
  let form!: PolicyForm;
  function Editor() {
    form = usePolicyForm(onInvalid);
    return null;
  }
  renderToStaticMarkup(<Editor />);
  const interval = new FieldApi({ form, name: "schedule.interval" });
  const latest = new FieldApi({ form, name: "retention.latest" });
  const cleanup = [form.mount(), interval.mount(), latest.mount()];
  onTestFinished(() => {
    for (const unmount of cleanup.reverse()) unmount();
  });
  return { form, interval, latest, onInvalid };
}

describe("policy editor", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.target.kind = "HOST";
    mocks.hasMergedLists = false;
  });

  it("maps nested list edits to the policy option, excluding internal metadata", () => {
    expect(getPolicyDefinedFieldPath("files.exclusions[3].rule")).toEqual({
      section: "files",
      field: "exclusions",
    });
    expect(getPolicyDefinedFieldPath("definedFields.files")).toBeUndefined();
  });

  it("does not override inherited settings when a field only loses focus", () => {
    const { form, latest } = createEditor();
    latest.handleBlur();
    expect(form.state.isDirty).toBe(false);
    expect(form.state.values.definedFields?.retention).toEqual([]);
  });

  it("keeps a repeated selection inherited when the value has not changed", () => {
    const { form, latest } = createEditor();
    latest.handleChange(defaultVaultPolicy.retention.latest);
    expect(form.state.isDefaultValue).toBe(true);
    expect(form.state.values.definedFields?.retention).toEqual([]);
  });

  it("restores the original value and clears errors when canceling a new override", async () => {
    const { form, latest } = createEditor();
    latest.handleChange(-3);
    await form.handleSubmit();
    expect(form.state.isValid).toBe(false);
    setPolicyFieldDefined({
      formApi: form,
      section: "retention",
      field: "latest",
      defined: false,
    });
    expect(form.state.values.retention.latest).toBe(
      defaultVaultPolicy.retention.latest,
    );
    expect(form.state.isDefaultValue).toBe(true);
    expect(latest.state.meta.errors).toEqual([]);
    expect(form.state.isValid).toBe(true);
  });

  it("does not copy merged parent lists when saving an unrelated edit", async () => {
    mocks.hasMergedLists = true;
    const { form, latest } = createEditor();
    latest.handleChange(3);
    await form.handleSubmit();
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({
        retention: { latest: 3 },
        schedule: { interval: "3600", times: [{ hour: 9, minute: 0 }] },
        compression: {
          extensionAllowlist: [".log"],
          extensionDenylist: [".zip"],
        },
      }),
    );
  });

  it("restores the original override order when canceling an inheritance change", () => {
    mocks.hasMergedLists = true;
    const { form } = createEditor();
    for (const defined of [false, true]) {
      setPolicyFieldDefined({
        formApi: form,
        section: "schedule",
        field: "interval",
        defined,
      });
    }
    expect(form.state.isDefaultValue).toBe(true);
  });

  it("keeps edits made after the submitted values were captured", async () => {
    const { form, interval } = createEditor();
    interval.handleChange("900");
    mocks.save.mockImplementation(async () => {
      interval.handleChange("600");
    });
    await form.handleSubmit();
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ schedule: { interval: "900" } }),
    );
    expect(form.state.values.schedule.interval).toBe("600");
    expect(form.state.isDirty).toBe(true);
  });

  it.each([
    "",
    " ",
    ".",
    "some/file",
    "*.mp4",
    "tar.gz",
  ])("keeps invalid compression extension %j out of saves until corrected", async (extension) => {
    const { form, onInvalid } = createEditor();
    const list = new FieldApi({ form, name: "compression.extensionAllowlist" });
    onTestFinished(list.mount());
    list.pushValue("");
    const entry = new FieldApi({
      form,
      name: "compression.extensionAllowlist[0]",
    });
    onTestFinished(entry.mount());
    entry.handleChange(extension);
    await form.handleSubmit();
    expect(mocks.save).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledWith(true);
    expect(entry.state.meta.errors).toHaveLength(1);
    entry.handleChange(".gz");
    await form.handleSubmit();
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ compression: { extensionAllowlist: [".gz"] } }),
    );
  });

  it("clears nested validation when an edited list returns to its parent", async () => {
    const { form } = createEditor();
    const list = new FieldApi({ form, name: "compression.extensionAllowlist" });
    onTestFinished(list.mount());
    list.pushValue("");
    const entry = new FieldApi({
      form,
      name: "compression.extensionAllowlist[0]",
    });
    onTestFinished(entry.mount());
    await form.handleSubmit();
    expect(form.state.isValid).toBe(false);
    setPolicyFieldDefined({
      formApi: form,
      section: "compression",
      field: "extensionAllowlist",
      defined: false,
    });
    expect(form.state.isValid).toBe(true);
    expect(form.state.values).toStrictEqual(form.options.defaultValues);
    expect(form.state.isDefaultValue).toBe(true);
  });

  it("validates hidden rule-file entries before activating a draft", async () => {
    mocks.target.kind = "DRAFT_SOURCE";
    const { form, onInvalid } = createEditor();
    const activate = vi.fn();
    form.setFieldValue("files.exclusionRuleFiles", [
      { filename: "../ignore.txt" },
    ]);
    await form.handleSubmit({ activate });
    expect(activate).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledWith(true);
    expect(form.state.isValid).toBe(false);
  });

  it("reloads the effective setting after removing a saved override", async () => {
    const { form } = createEditor();
    setPolicyFieldDefined({
      formApi: form,
      section: "schedule",
      field: "interval",
      defined: false,
    });
    mocks.getQueryData.mockReturnValue({
      defined: emptyPolicy,
      effective: defaultVaultPolicy,
      definedFields: getDefinedFields(emptyPolicy),
    });
    await form.handleSubmit();
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ schedule: {} }),
    );
    expect(mocks.getQueryData).toHaveBeenCalledWith(["work", "HOST:Studio"]);
    expect(form.state.values.schedule.interval).toBe(
      defaultVaultPolicy.schedule.interval,
    );
    expect(form.state.isDirty).toBe(false);
  });

  it("keeps edits after a failed save and reverts only on explicit reset", async () => {
    const { form, interval } = createEditor();
    interval.handleChange("900");
    mocks.save.mockRejectedValue(new Error("offline"));
    await expect(form.handleSubmit()).rejects.toThrow("offline");
    expect(form.state.isDirty).toBe(true);
    expect(form.state.isSubmitSuccessful).toBe(false);
    expect(form.state.values.schedule.interval).toBe("900");
    form.reset();
    expect(form.state.values.schedule.interval).toBe("3600");
    expect(form.state.isDirty).toBe(false);
  });

  it("validates before activating a draft and only submits overrides", async () => {
    mocks.target.kind = "DRAFT_SOURCE";
    const { form, latest, onInvalid } = createEditor();
    const activate = vi.fn();
    latest.handleChange(-1);
    await form.handleSubmit({ activate });
    expect(onInvalid).toHaveBeenCalledWith(true);
    expect(activate).not.toHaveBeenCalled();
    latest.handleChange(3);
    await form.handleSubmit({ activate });
    expect(activate).toHaveBeenCalledWith(
      expect.objectContaining({
        retention: { latest: 3 },
        schedule: { interval: "3600" },
        files: {},
        compression: {},
      }),
    );
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("cannot activate a draft against a regular policy target", async () => {
    const { form } = createEditor();
    const activate = vi.fn();
    await form.handleSubmit({ activate });
    expect(activate).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});

import {
  normalizeExclusionExtension,
  useEditExclusionForm,
} from "@desktop/hooks/forms/use-edit-exclusion-form";
import { renderToStaticMarkup } from "react-dom/server";

describe("exclusion extension input", () => {
  it.each(["tmp", ".tmp", "*.tmp", " .tmp "])("normalizes %j", (input) => {
    expect(normalizeExclusionExtension(input)).toBe("tmp");
  });

  it.each([
    "",
    " ",
    ".",
    "*.",
    "*.*",
    "logs/tmp",
    "logs\\tmp",
    "tmp?",
  ])("rejects a missing extension, path or wildcard %j", (input) => {
    expect(normalizeExclusionExtension(input)).toBeUndefined();
  });

  it("preserves imported wildcard rules but normalizes new multi-part extensions", async () => {
    const save = vi.fn();
    let form!: ReturnType<typeof useEditExclusionForm>;
    function Editor() {
      form = useEditExclusionForm("*.log?", undefined, save);
      return null;
    }
    renderToStaticMarkup(<Editor />);
    onTestFinished(form.mount());
    await form.handleSubmit();
    expect(save).toHaveBeenLastCalledWith("*.log?");
    form.setFieldValue("extension", ".tar.gz");
    await form.handleSubmit();
    expect(save).toHaveBeenLastCalledWith("*.tar.gz");
  });
});

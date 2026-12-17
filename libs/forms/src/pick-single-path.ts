import { showErrorToast } from "@blinkdisk/utils/error-toast";

type DialogResult =
  | { canceled: boolean; filePaths: string[] }
  | { canceled: boolean; filePath?: string };

export async function pickSinglePath(
  open: () => Promise<DialogResult> | undefined,
) {
  try {
    const result = await open();
    if (result?.canceled) return;
    if (result) {
      const paths =
        "filePaths" in result ? result.filePaths : [result.filePath];
      if (paths.length === 1 && paths[0]) return paths[0];
    }
  } catch {
    // Native errors can contain private paths. Only show a localized message.
  }
  showErrorToast({ code: "FILE_PICKER_UNAVAILABLE" });
}

export async function openFolder(path: string) {
  try {
    const error = await window.electron.shell.open.folder(path);
    return !error;
  } catch {
    return false;
  }
}

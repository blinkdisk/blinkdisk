const windowsDeviceName =
  /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³]) *(?:\.|$)/i;

export function isValidPathComponent(
  name: unknown,
  platform: string,
): name is string {
  if (
    typeof name !== "string" ||
    !name ||
    name === "." ||
    name === ".." ||
    name.includes("/") ||
    name.includes("\0")
  )
    return false;

  if (platform !== "win32") return true;
  if (/[\\<>:"|?*]|[. ]$/.test(name) || windowsDeviceName.test(name))
    return false;
  for (const character of name) {
    if (character.charCodeAt(0) < 32) return false;
  }
  return true;
}

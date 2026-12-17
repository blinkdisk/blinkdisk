export function isAuthorizationCode(code: string) {
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(code)) return false;

  try {
    const decoded: unknown = JSON.parse(
      atob(code.replaceAll("-", "+").replaceAll("_", "/")),
    );

    return (
      !!decoded &&
      typeof decoded === "object" &&
      "identifier" in decoded &&
      typeof decoded.identifier === "string" &&
      !!decoded.identifier &&
      "state" in decoded &&
      typeof decoded.state === "string" &&
      !!decoded.state
    );
  } catch {
    return false;
  }
}

export async function pasteAuthorizationCode(isCurrent: () => boolean) {
  try {
    const token = (await window.electron.clipboard.read()).trim();
    if (!isCurrent()) return null;
    if (!token) return { ok: false, reason: "clipboardEmpty" } as const;
    if (!isAuthorizationCode(token))
      return { ok: false, reason: "invalidClipboard" } as const;

    const result = await window.electron.auth.token({ token });
    return isCurrent() ? result : null;
  } catch {
    // IPC exceptions can contain clipboard text or the authorization code.
    return isCurrent()
      ? ({ ok: false, reason: "unexpectedError" } as const)
      : null;
  }
}

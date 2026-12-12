export function nextDirectoryRow(
  key: string,
  index: number,
  count: number,
  pageSize: number,
) {
  switch (key) {
    case "ArrowUp":
      return Math.max(0, index - 1);
    case "ArrowDown":
      return Math.min(count - 1, index + 1);
    case "Home":
      return 0;
    case "End":
      return count - 1;
    case "PageUp":
      return Math.max(0, index - Math.max(1, pageSize));
    case "PageDown":
      return Math.min(count - 1, index + Math.max(1, pageSize));
  }
}

export function focusDirectoryRow(
  container: HTMLElement,
  index: number,
  action: boolean,
) {
  const row = container.querySelector(`tr[aria-rowindex="${index + 2}"]`);
  if (!row) return false;
  const control =
    (action &&
      row.querySelector<HTMLElement>(
        "[data-directory-action]:not(:disabled)",
      )) ||
    row.querySelector<HTMLElement>('[role="checkbox"]');
  if (!control) return false;
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}

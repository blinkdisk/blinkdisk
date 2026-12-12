import {
  focusDirectoryRow,
  nextDirectoryRow,
} from "@desktop/components/directories/navigation";

describe("keyboard navigation in a virtualized folder", () => {
  it.each([
    ["ArrowDown", 0, 1],
    ["ArrowDown", 99999, 99999],
    ["ArrowUp", 0, 0],
    ["ArrowUp", 600, 599],
    ["Home", 63075, 0],
    ["End", 0, 99999],
    ["PageDown", 62, 70],
    ["PageUp", 64, 56],
    ["PageDown", 99995, 99999],
    ["PageUp", 3, 0],
    ["Enter", 111, undefined],
    [" ", 111, undefined],
  ] as const)("moves %s from %i to %s, leaving activation to the control", (key, index, want) => {
    expect(nextDirectoryRow(key, index, 100000, 8)).toBe(want);
  });

  it("waits for the requested row to be mounted, then focuses the same column without activating it", () => {
    const checkbox = {
      focus: vi.fn(),
      scrollIntoView: vi.fn(),
      click: vi.fn(),
    };
    const action = { focus: vi.fn(), scrollIntoView: vi.fn(), click: vi.fn() };
    const row = {
      querySelector: (selector: string) =>
        selector.startsWith("[data-directory-action]") ? action : checkbox,
    };
    const querySelector = vi
      .fn()
      .mockReturnValueOnce(null)
      .mockReturnValue(row);
    const container = { querySelector } as unknown as HTMLElement;
    expect(focusDirectoryRow(container, 99999, true)).toBe(false);
    expect(focusDirectoryRow(container, 99999, true)).toBe(true);
    expect(querySelector).toHaveBeenCalledWith('tr[aria-rowindex="100001"]');
    expect(action.focus).toHaveBeenCalledOnce();
    expect(checkbox.focus).not.toHaveBeenCalled();
    expect(focusDirectoryRow(container, 99999, false)).toBe(true);
    expect(checkbox.focus).toHaveBeenCalledOnce();
    expect(action.click).not.toHaveBeenCalled();
    expect(checkbox.click).not.toHaveBeenCalled();
  });
});

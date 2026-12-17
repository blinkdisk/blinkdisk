import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

const frame = readFileSync(
  new URL("../components/blog/demo-frame.html", import.meta.url),
  "utf8",
);

it("reports the first rendered view even when a hidden frame defers resize events", () => {
  const script = frame.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!script) throw new Error("Missing demo frame script");
  const parent = {};
  const port = { postMessage: vi.fn() };
  const observe = vi.fn();
  const view = {
    offsetHeight: 0,
    contains: () => false,
    replaceChildren: () => {
      view.offsetHeight = 270;
    },
  };
  let render!: (message: { data: string }) => void;
  let resize!: () => void;

  // Run only the trusted frame. The worker is a stub that never executes demo code.
  runInNewContext(script, {
    parent,
    document: {
      querySelector: () => view,
      createElement: () => ({ content: { querySelectorAll: () => [] } }),
    },
    addEventListener: (_: string, start: (event: unknown) => void) =>
      start({ source: parent, ports: [port], data: "" }),
    removeEventListener: vi.fn(),
    Blob,
    URL: { createObjectURL: () => "blob:test" },
    Worker: class {
      addEventListener = vi.fn();
      set onmessage(handler: typeof render) {
        render = handler;
      }
    },
    ResizeObserver: class {
      constructor(handler: typeof resize) {
        resize = handler;
      }
      observe = observe;
    },
  });

  expect(port.postMessage).not.toHaveBeenCalled();
  render({ data: "First view" });
  expect(port.postMessage).toHaveBeenCalledWith(270);
  expect(observe).toHaveBeenCalledWith(view);

  view.offsetHeight = 320;
  resize();
  expect(port.postMessage).toHaveBeenLastCalledWith(320);
});

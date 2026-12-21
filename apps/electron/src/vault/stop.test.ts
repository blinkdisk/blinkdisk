import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { stopVaultProcess, waitForVaultStop } from "@electron/vault/stop";
import type { VaultServer } from "@electron/vault/types";

vi.mock("@electron/log", () => ({ log: { error: vi.fn() } }));

function worker() {
  const proc = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    exitCode: null,
    signalCode: null,
    killed: false,
    kill: vi.fn(() => true),
  });
  return proc as unknown as VaultServer["process"];
}

describe("vault shutdown", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("requests a graceful exit before releasing a vault config", async () => {
    const proc = worker();
    stopVaultProcess("graceful", proc);
    stopVaultProcess("graceful", proc);
    expect(proc.stdin.writableEnded).toBe(true);
    expect(proc.kill).not.toHaveBeenCalled();
    const stopped = waitForVaultStop("graceful");
    expect(stopped).toBeDefined();
    proc.emit("exit", 0);
    await stopped;
    await vi.advanceTimersByTimeAsync(5000);
    expect(proc.kill).not.toHaveBeenCalled();
    expect(waitForVaultStop("graceful")).toBeUndefined();
  });

  it("falls back to termination when a worker ignores EOF", async () => {
    const proc = worker();
    stopVaultProcess("stalled", proc);
    await vi.advanceTimersByTimeAsync(3999);
    expect(proc.kill).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(proc.kill).toHaveBeenCalledOnce();
    expect(waitForVaultStop("stalled")).toBeDefined();
    proc.emit("close", 0);
    expect(waitForVaultStop("stalled")).toBeUndefined();
  });
});

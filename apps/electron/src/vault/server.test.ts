vi.mock("@blinkdisk/utils/id", () => ({ generateId: vi.fn(() => "mock-id") }));
vi.mock("@electron/backup-notifications", () => ({
  handleBackupEvent: vi.fn(),
}));
vi.mock("node:fs", () => ({
  existsSync: vi.fn(() => false),
  renameSync: vi.fn(),
}));
vi.mock("@electron/log", () => ({ log: { info: vi.fn(), error: vi.fn() } }));
vi.mock("@electron/path", () => ({
  corePath: vi.fn(),
  globalVaultDirectory: vi.fn(() => "/mock"),
}));
vi.mock("@electron/vault/fetch", () => ({ fetchVault: vi.fn() }));
vi.mock("@electron/window", () => ({ sendWindow: vi.fn() }));
vi.mock("child_process", () => ({ spawn: vi.fn() }));
vi.mock("node:child_process", () => ({ spawn: vi.fn() }));
vi.mock("electron", () => ({ app: { isPackaged: false } }));
vi.mock("tough-cookie", () => ({ CookieJar: vi.fn() }));

import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { VAULT_SERVER_START_TIMEOUT_MS } from "@blinkdisk/constants/vault";
import { handleBackupEvent } from "@electron/backup-notifications";
import { fetchVault } from "@electron/vault/fetch";
import {
  calculateStatusPollDelay,
  cancelPendingVaultStarts,
  monitorVaultStatus,
  parseServerLine,
  startVaultServer,
} from "@electron/vault/server";
import { waitForVaultStop } from "@electron/vault/stop";
import type { VaultInstance } from "@electron/vault/types";
import { sendWindow } from "@electron/window";
import { CookieJar } from "tough-cookie";

describe("parseServerLine", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("parses SERVER ADDRESS line", () => {
    const result = parseServerLine("SERVER ADDRESS: https://127.0.0.1:12345");
    expect(result).toEqual({
      key: "SERVER ADDRESS",
      value: "https://127.0.0.1:12345",
    });
  });

  it("parses SERVER PASSWORD line", () => {
    const result = parseServerLine("SERVER PASSWORD: abc123");
    expect(result).toEqual({ key: "SERVER PASSWORD", value: "abc123" });
  });

  it("parses SERVER CONTROL PASSWORD line", () => {
    const result = parseServerLine("SERVER CONTROL PASSWORD: xyz789");
    expect(result).toEqual({ key: "SERVER CONTROL PASSWORD", value: "xyz789" });
  });

  it("parses SERVER CERT SHA256 line", () => {
    const result = parseServerLine("SERVER CERT SHA256: abcdef");
    expect(result).toEqual({ key: "SERVER CERT SHA256", value: "abcdef" });
  });

  it("parses SERVER CERTIFICATE line and decodes base64", () => {
    const encoded = Buffer.from("hello").toString("base64");
    const result = parseServerLine(`SERVER CERTIFICATE: ${encoded}`);
    expect(result).toEqual({
      key: "SERVER CERTIFICATE",
      value: encoded,
      decoded: "hello",
    });
  });

  it("parses BDC SPACE UPDATE line with JSON", () => {
    const result = parseServerLine('BDC SPACE UPDATE: {"used":100}');
    expect(result).toEqual({
      key: "BDC SPACE UPDATE",
      value: '{"used":100}',
      parsed: { used: 100 },
    });
  });

  it("returns BDC VAULT DELETED for vault deleted lines", () => {
    const result = parseServerLine("BDC VAULT DELETED: ");
    expect(result).toEqual({ key: "BDC VAULT DELETED" });
  });

  it("returns NOTIFICATION for notification lines", () => {
    const result = parseServerLine("NOTIFICATION: something");
    expect(result).toEqual({ key: "NOTIFICATION" });
  });

  it("only accepts explicit, anonymous backup events", () => {
    const source = "2".repeat(64);
    const id = "82f3d9fa-f7ce-4be6-a705-ce889de79307";
    for (const status of ["FAILED", "PARTIAL", "SUCCESS", "REMOVED"]) {
      expect(
        parseServerLine(`BDC BACKUP EVENT: ${source} ${status} ${id}`),
      ).toEqual({
        key: "BDC BACKUP EVENT",
        event: { source, status, id },
      });
    }

    for (const payload of [
      `/home/photos FAILED ${id}`,
      `${source} FAILED private.txt`,
      `${source} FAILED ${id} private.txt`,
      `${source} CANCELED ${id}`,
      `${source} RUNNING ${id}`,
    ])
      expect(parseServerLine(`BDC BACKUP EVENT: ${payload}`)).toBeNull();
  });

  it("returns null for lines without delimiter", () => {
    const result = parseServerLine("no delimiter here");
    expect(result).toBeNull();
  });

  it("returns unknown for unrecognized keys", () => {
    const line = "SOME OTHER KEY: value";
    const result = parseServerLine(line);
    expect(result).toEqual({ key: "unknown", raw: line });
  });
});

describe("startVaultServer", () => {
  function createMockProcess() {
    // biome-ignore lint/suspicious/noExplicitAny: minimal child process stub
    const proc = new EventEmitter() as any;
    proc.stdout = new EventEmitter();
    proc.stderr = new PassThrough();
    proc.kill = vi.fn(() => proc.emit("exit", 0));
    return proc;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    const cookieJarStub = function (this: Record<string, unknown>) {
      this.setCookieSync = vi.fn();
      this.getCookieStringSync = vi.fn();
    };
    vi.mocked(CookieJar).mockImplementation(
      cookieJarStub as unknown as () => CookieJar,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("normalizes synchronous spawn failures for Electron IPC", async () => {
    vi.mocked(spawn).mockImplementationOnce(() => {
      throw new Error("spawn failed");
    });
    await expect(startVaultServer("test")).rejects.toMatchObject({
      code: "VAULT_SERVER_UNAVAILABLE",
      message: expect.stringContaining("VAULT_SERVER_UNAVAILABLE"),
    });
  });

  it("handles split fields and updates without logging other lines or resetting cookies", async () => {
    const proc = createMockProcess();
    vi.mocked(spawn).mockReturnValue(proc);
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const launch = startVaultServer("test", "scheduled", "NETWORK_DRIVE");

    proc.stderr.write("SERVER ADDR");
    proc.stderr.write("ESS: https://127.0.0.1:12345\r\nSERVER PASSWORD: secre");
    proc.stderr.write(
      "t\r\nDEBUG: listening\r\nSERVER CONTROL PASSWORD: control\r\n",
    );
    proc.stderr.write("SERVER CERT SHA256: hash\r\nSERVER CERTIFICATE: Y2V");
    proc.stderr.write("ydA==\r\n");
    const server = await launch;
    proc.stderr.write("BDC SPACE UPDATE: invalid JSON\n");
    proc.stderr.write('BDC SPACE UPDATE: {"us');
    proc.stderr.write('ed":12}\n');
    const source = "a".repeat(64);
    const id = "536f2d8e-8499-4894-8ec2-5f20b04efa21";
    proc.stderr.write(`BDC BACKUP EVENT: ${source} FAI`);
    proc.stderr.write(`LED ${id}\nNOTIFICATION: private filename\n`);

    expect(vi.mocked(spawn).mock.calls[0]?.[1]).not.toContain(
      "--kopiaui-notifications",
    );
    expect(vi.mocked(spawn).mock.calls[0]?.[2]).toMatchObject({
      env: {
        BLINKDISK_BACKUP_EVENTS: "1",
        BLINKDISK_BACKUP_PAUSE: "scheduled",
        BLINKDISK_VAULT_ID: "test",
        BLINKDISK_VAULT_PROVIDER: "NETWORK_DRIVE",
      },
    });
    expect(handleBackupEvent).toHaveBeenCalledExactlyOnceWith({
      source,
      status: "FAILED",
      id,
    });

    expect(server).toMatchObject({
      address: "https://127.0.0.1:12345",
      password: "secret",
      controlPassword: "control",
      certificate: "cert",
    });
    expect(info.mock.calls).toEqual([["[test] DEBUG: listening"]]);
    info.mockRestore();
    expect(server.cookies.setCookieSync).toHaveBeenCalledOnce();
    expect(sendWindow).toHaveBeenCalledExactlyOnceWith("space.update", {
      vaultId: "test",
      space: { used: 12 },
    });
  });

  it("fails cleanly if the startup stream breaks", async () => {
    const proc = createMockProcess();
    vi.mocked(spawn).mockReturnValue(proc);
    const launch = startVaultServer("test");
    proc.stderr.emit("error", new Error("Read failed"));
    await expect(launch).rejects.toMatchObject({
      code: "VAULT_SERVER_UNAVAILABLE",
    });
    expect(proc.kill).toHaveBeenCalledOnce();
  });

  it("fails immediately on incomplete startup output instead of waiting for a timeout", async () => {
    const proc = createMockProcess();
    vi.mocked(spawn).mockReturnValue(proc);
    const launch = startVaultServer("test");
    proc.stderr.end("SERVER PASSWORD: incomplete");
    await expect(launch).rejects.toMatchObject({
      code: "VAULT_SERVER_UNAVAILABLE",
    });
    expect(proc.kill).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops unfinished launches immediately on shutdown and clears their timers", async () => {
    const first = createMockProcess();
    const second = createMockProcess();
    vi.mocked(spawn).mockReturnValueOnce(first).mockReturnValueOnce(second);
    const pending = Promise.allSettled([
      startVaultServer("a"),
      startVaultServer("b"),
    ]);
    cancelPendingVaultStarts();
    cancelPendingVaultStarts();
    const results = await pending;
    expect(results.map((result) => result.status)).toEqual([
      "rejected",
      "rejected",
    ]);
    expect(first.kill).toHaveBeenCalledOnce();
    expect(second.kill).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects and kills the process when startup times out", async () => {
    const proc = createMockProcess();
    vi.mocked(spawn).mockReturnValue(proc);

    const promise = startVaultServer("test");
    const expectation = expect(promise).rejects.toMatchObject({
      code: "VAULT_SERVER_UNAVAILABLE",
    });

    await vi.advanceTimersByTimeAsync(VAULT_SERVER_START_TIMEOUT_MS);
    await expectation;
    expect(proc.kill).toHaveBeenCalled();
  });

  it("rejects when the process fails to spawn", async () => {
    const proc = createMockProcess();
    proc.kill.mockReturnValueOnce(false);
    vi.mocked(spawn).mockReturnValue(proc);

    const promise = startVaultServer("test");
    const expectation = expect(promise).rejects.toMatchObject({
      code: "VAULT_SERVER_UNAVAILABLE",
    });

    proc.emit("error", new Error("spawn ENOENT"));
    await expectation;
    const stopped = waitForVaultStop("test");
    expect(stopped).toBeDefined();
    proc.emit("close", -1);
    await stopped;
    expect(waitForVaultStop("test")).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects when the process exits before it is ready", async () => {
    const proc = createMockProcess();
    vi.mocked(spawn).mockReturnValue(proc);

    const promise = startVaultServer("test");
    const expectation = expect(promise).rejects.toMatchObject({
      code: "VAULT_SERVER_UNAVAILABLE",
    });

    proc.emit("exit", 1);
    await expectation;
  });

  it("resolves once all startup lines are parsed and does not settle again", async () => {
    const proc = createMockProcess();
    vi.mocked(spawn).mockReturnValue(proc);

    const promise = startVaultServer("test");

    const cert = Buffer.from("certificate").toString("base64");
    proc.stderr.write(
      [
        "SERVER ADDRESS: https://127.0.0.1:12345",
        "SERVER PASSWORD: pw",
        "SERVER CONTROL PASSWORD: cpw",
        "SERVER CERT SHA256: hash",
        `SERVER CERTIFICATE: ${cert}`,
        "",
      ].join("\n"),
    );

    const server = await promise;
    expect(server.address).toBe("https://127.0.0.1:12345");
    expect(server.password).toBe("pw");

    cancelPendingVaultStarts();
    await vi.advanceTimersByTimeAsync(VAULT_SERVER_START_TIMEOUT_MS);
    proc.emit("exit", 0);
    expect(proc.kill).not.toHaveBeenCalled();
  });
});

describe("calculateStatusPollDelay", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 100 for iteration 1", () => {
    expect(calculateStatusPollDelay(1)).toBe(100);
  });

  it("returns 500 for iteration 5", () => {
    expect(calculateStatusPollDelay(5)).toBe(500);
  });

  it("returns 900 for iteration 9", () => {
    expect(calculateStatusPollDelay(9)).toBe(900);
  });

  it("returns 1000 for iteration 10", () => {
    expect(calculateStatusPollDelay(10)).toBe(1000);
  });

  it("returns 1000 for iteration 100", () => {
    expect(calculateStatusPollDelay(100)).toBe(1000);
  });
});

describe("monitorVaultStatus", () => {
  let vault: VaultInstance;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(fetchVault).mockReset();
    vault = {
      id: "test",
      status: "STARTING",
      server: {} as VaultInstance["server"],
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("backs off on errors and ignores malformed results before recovering", async () => {
    vi.mocked(fetchVault)
      .mockRejectedValueOnce(new Error("ECONNREFUSED"))
      .mockResolvedValueOnce({ error: "not ready" })
      .mockResolvedValueOnce({ connected: false })
      .mockResolvedValue({ connected: true });
    const stop = monitorVaultStatus(vault);
    await vi.advanceTimersByTimeAsync(99);
    expect(fetchVault).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(200);
    expect(fetchVault).toHaveBeenCalledTimes(2);
    expect(vault.status).toBe("STARTING");
    await vi.advanceTimersByTimeAsync(1);
    expect(vault.status).toBe("SETUP");
    await vi.advanceTimersByTimeAsync(300);
    expect(vault.status).toBe("RUNNING");
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps the task accessible while a disconnected drive reconnects", async () => {
    vi.mocked(fetchVault).mockResolvedValue({
      connected: false,
      initTaskID: "connecting",
    });
    const stop = monitorVaultStatus(vault);
    await vi.advanceTimersByTimeAsync(VAULT_SERVER_START_TIMEOUT_MS * 2);
    expect(vault).toMatchObject({ status: "STARTING", initTask: "connecting" });
    vi.mocked(fetchVault).mockResolvedValue({
      connected: true,
      initTaskID: "connecting",
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(vault.status).toBe("RUNNING");
    expect(vault.initTask).toBeUndefined();
    stop();
  });

  it("exposes a retry for an unresponsive engine and still accepts a late first status", async () => {
    let finish!: (value: unknown) => void;
    vi.mocked(fetchVault).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const stop = monitorVaultStatus(vault);
    await vi.advanceTimersByTimeAsync(VAULT_SERVER_START_TIMEOUT_MS);
    expect(vault.status).toBe("FAILED");
    expect(fetchVault).toHaveBeenCalledOnce();
    finish({ connected: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(vault.status).toBe("RUNNING");
    stop();
  });

  it("discards responses outstanding at shutdown and never polls again", async () => {
    let finish!: (value: unknown) => void;
    vi.mocked(fetchVault).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const stop = monitorVaultStatus(vault);
    stop();
    finish({ connected: true });
    await vi.advanceTimersByTimeAsync(VAULT_SERVER_START_TIMEOUT_MS * 2);
    expect(vault.status).toBe("STARTING");
    expect(fetchVault).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

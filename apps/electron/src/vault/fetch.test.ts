import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import {
  link,
  mkdtemp,
  readdir,
  readFile,
  rm,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { VAULT_REQUEST_TIMEOUT_MARKER } from "@blinkdisk/utils/error";
import { fetchVault } from "@electron/vault/fetch";
import type { VaultInstance } from "@electron/vault/types";

const request = vi.hoisted(() => vi.fn());
vi.mock("node:https", () => ({ default: { request } }));
vi.mock("node:fs/promises", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  return { ...fs, link: vi.fn(fs.link), unlink: vi.fn(fs.unlink) };
});
vi.mock("node:crypto", async (importOriginal) => {
  const crypto = await importOriginal<typeof import("node:crypto")>();
  return { ...crypto, randomUUID: vi.fn(crypto.randomUUID) };
});

const vault = {
  server: {
    address: "https://127.0.0.1:12345",
    certificate: "test",
    password: "test",
    controlPassword: "control-test",
  },
} as VaultInstance;
const object = { method: "GET", path: "/api/v1/objects/test" } as const;

function mockResponse(
  statusCode = 200,
  headers: Record<string, string | string[]> = {},
) {
  const body = Object.assign(new PassThrough(), {
    statusCode,
    headers,
    complete: true,
  });
  let timeout: () => void;
  const client = new EventEmitter();
  request.mockImplementationOnce((_config, respond) =>
    Object.assign(client, {
      end: () => respond(body),
      setTimeout: (_ms: number, callback: () => void) => {
        timeout = callback;
      },
      destroy: (error: Error) => client.emit("error", error),
    }),
  );
  return { body, timeout: () => timeout() };
}

describe("server control", () => {
  it("keeps control cookies out of the renderer session", async () => {
    const setCookieSync = vi.fn();
    const server = { ...vault.server, cookies: { setCookieSync } };
    const { body } = mockResponse(200, {
      "set-cookie": ["Kopia-Auth-Cookie=control; Path=/"],
    });
    const request = fetchVault(
      { ...vault, server } as unknown as VaultInstance,
      {
        method: "POST",
        variant: "main",
        path: "/api/v1/control/backup-pause",
      },
    );
    body.end('{"mode":"scheduled"}');
    await expect(request).resolves.toEqual({ mode: "scheduled" });
    expect(setCookieSync).not.toHaveBeenCalled();
  });

  it.each([
    404, 405, 500,
  ])("rejects unsuccessful control responses (HTTP %i)", async (statusCode) => {
    mockResponse(statusCode);
    await expect(
      fetchVault(vault, {
        variant: "main",
        method: "POST",
        path: "/api/v1/control/backup-pause",
      }),
    ).rejects.toThrow(
      statusCode === 500 ? "VAULT_CONTROL_FAILED" : "UNSUPPORTED_VAULT_CONTROL",
    );
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        headers: {
          Authorization: `Basic ${Buffer.from("server-control:control-test").toString("base64")}`,
        },
      }),
      expect.any(Function),
    );
  });
});

describe("restore downloads", () => {
  let directory: string;
  let filePath: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "blinkdisk-download-"));
    filePath = join(directory, "notes.txt");
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
    vi.resetAllMocks();
    vi.restoreAllMocks();
  });

  it.each([
    "EPERM",
    "EBUSY",
  ])("retries a transient %s during cleanup without republishing the file", async (code) => {
    vi.mocked(unlink).mockRejectedValueOnce({ code });
    mockResponse().body.end("restored");
    await expect(
      fetchVault(vault, { ...object, filePath }),
    ).resolves.toBeNull();
    expect(link).toHaveBeenCalledOnce();
    expect(unlink).toHaveBeenCalledTimes(2);
    expect(await readFile(filePath, "utf8")).toBe("restored");
    expect(await readdir(directory)).toEqual(["notes.txt"]);
  });

  it("accepts a temporary file that is already gone", async () => {
    vi.mocked(unlink).mockImplementationOnce(async (path) => {
      await rm(path);
      throw Object.assign(new Error("Already removed"), { code: "ENOENT" });
    });
    mockResponse().body.end("restored");
    await expect(
      fetchVault(vault, { ...object, filePath }),
    ).resolves.toBeNull();
    expect(unlink).toHaveBeenCalledOnce();
    expect(await readFile(filePath, "utf8")).toBe("restored");
    expect(await readdir(directory)).toEqual(["notes.txt"]);
  });

  it.each([
    "link",
    "copy",
  ])("warns about persistent cleanup failure after a successful %s without losing the restored file", async (method) => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    if (method === "copy")
      vi.mocked(link).mockRejectedValue({ code: "ENOTSUP" });
    vi.mocked(unlink).mockRejectedValue({ code: "EPERM", path: directory });
    mockResponse().body.end("restored");
    await expect(fetchVault(vault, { ...object, filePath })).resolves.toBe(
      "CLEANUP_NEEDED",
    );
    expect(unlink).toHaveBeenCalledTimes(3);
    expect(link).toHaveBeenCalledOnce();
    expect(await readFile(filePath, "utf8")).toBe("restored");
    expect((await readdir(directory)).sort()).toEqual([
      expect.stringMatching(/^\.blinkdisk-.*\.tmp$/),
      "notes.txt",
    ]);
    expect(warning).toHaveBeenCalledExactlyOnceWith(
      expect.any(String),
      "EPERM",
    );
    expect(JSON.stringify(warning.mock.calls)).not.toContain(directory);
  });

  it("keeps the original download error if cleanup also fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(unlink).mockRejectedValue({ code: "EIO" });
    mockResponse(200, { "content-length": "99" }).body.end("short");
    await expect(fetchVault(vault, { ...object, filePath })).rejects.toThrow(
      "Incomplete vault download",
    );
    expect(unlink).toHaveBeenCalledOnce();
    expect(link).not.toHaveBeenCalled();
    expect(await readdir(directory)).not.toContain("notes.txt");
  });

  it.each([
    "notes.bin",
    "app.asar",
  ])("publishes a complete %s without touching existing temporary files", async (name) => {
    const path = join(directory, name);
    await writeFile(`${path}.tmp`, "existing");
    const bytes = Buffer.from([0, 0xff, 42, 0xfe, 1]);
    const { body } = mockResponse(200, {
      "content-length": String(bytes.length),
    });
    const download = fetchVault(vault, { ...object, filePath: path });
    body.write(bytes.subarray(0, 2));
    expect(await readdir(directory)).not.toContain(name);
    body.end(bytes.subarray(2));
    await expect(download).resolves.toBeNull();
    expect(await readFile(path)).toEqual(bytes);
    expect(await readFile(`${path}.tmp`, "utf8")).toBe("existing");
    expect((await readdir(directory)).sort()).toEqual([name, `${name}.tmp`]);
  });

  it("keeps a confirmed zero-byte object", async () => {
    const { body } = mockResponse(200, { "content-length": "0" });
    body.end();
    await fetchVault(vault, { ...object, filePath });
    expect(await readFile(filePath)).toHaveLength(0);
    expect(await readdir(directory)).toEqual(["notes.txt"]);
  });

  it("returns a complete UTF-8 link target split across chunks", async () => {
    const target = "../résumé";
    const bytes = Buffer.from(target);
    const { body } = mockResponse(200, {
      "content-length": String(bytes.length),
    });
    const download = fetchVault(vault, { ...object, raw: true });
    body.write(bytes.subarray(0, 5));
    body.end(bytes.subarray(5));
    await expect(download).resolves.toBe(target);
    expect(await readdir(directory)).toEqual([]);
  });

  it.each([
    204, 206, 302, 404, 500,
  ])("rejects HTTP %i before saving a file or returning a symlink target", async (status) => {
    for (const options of [{ filePath }, { raw: true }]) {
      const { body } = mockResponse(status);
      body.end("not object contents");
      await expect(
        fetchVault(vault, { ...object, ...options }),
      ).rejects.toThrow(`HTTP ${status}`);
    }
    expect(await readdir(directory)).toEqual([]);
  });

  it("preserves structured error payloads for ordinary JSON vault requests", async () => {
    const { body } = mockResponse(404);
    const error = { code: "NOT_FOUND", error: "mount point not found" };
    body.end(JSON.stringify(error));
    await expect(fetchVault(vault, object)).resolves.toEqual(error);
  });

  it.each([
    "renderer",
    "main",
  ] as const)("keeps malformed %s response bodies out of logs and errors", async (variant) => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    mockResponse().body.end("/private/financial-records.txt");
    await expect(fetchVault(vault, { ...object, variant })).rejects.toThrow(
      /^Invalid vault response$/,
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("rejects an unsolicited partial body even if the server says HTTP 200", async () => {
    mockResponse(200, { "content-range": "bytes 0-3/99" }).body.end("part");
    await expect(fetchVault(vault, { ...object, filePath })).rejects.toThrow(
      "Incomplete vault download",
    );
    expect(await readdir(directory)).toEqual([]);
  });

  it("closes a response arriving after the request has already failed", async () => {
    let respond!: (body: PassThrough) => void;
    const client = new EventEmitter();
    request.mockImplementationOnce((_config, callback) => {
      respond = callback;
      return Object.assign(client, {
        end: () => client.emit("error", new Error("Request canceled")),
        setTimeout: vi.fn(),
      });
    });
    await expect(fetchVault(vault, { ...object, filePath })).rejects.toThrow(
      "Request canceled",
    );
    const late = new PassThrough();
    respond(late);
    expect(late.destroyed).toBe(true);
    expect(await readdir(directory)).toEqual([]);
  });

  it("stops the download if the destination folder disappears", async () => {
    const { body } = mockResponse();
    const download = fetchVault(vault, {
      ...object,
      filePath: join(directory, "missing", "file"),
    });
    body.write("part");
    await expect(download).rejects.toMatchObject({ code: "ENOENT" });
    expect(body.destroyed).toBe(true);
    expect(await readdir(directory)).toEqual([]);
  });

  it.each([
    "aborted",
    "error",
    "timeout",
    "incomplete",
    "short",
  ])("removes staged bytes on a %s response", async (cause) => {
    for (const options of [{ filePath }, { raw: true }]) {
      const { body, timeout } = mockResponse(200, {
        "content-length": cause === "short" ? "99" : "4",
      });
      const download = fetchVault(vault, { ...object, ...options });
      body.write("part");
      if (cause === "aborted") body.destroy();
      else if (cause === "error") body.destroy(new Error("socket error"));
      else if (cause === "timeout") timeout();
      else {
        body.complete = cause !== "incomplete";
        body.end();
      }
      if (cause === "timeout")
        await expect(download).rejects.toThrow(VAULT_REQUEST_TIMEOUT_MARKER);
      else await expect(download).rejects.toThrow();
      expect(await readdir(directory)).toEqual([]);
    }
  });

  it("does not overwrite a file created while its download was in flight", async () => {
    const { body } = mockResponse();
    const download = fetchVault(vault, { ...object, filePath });
    body.write("new");
    await writeFile(filePath, "existing", { flag: "wx" });
    body.end(" contents");
    await expect(download).rejects.toMatchObject({ code: "EEXIST" });
    expect(await readFile(filePath, "utf8")).toBe("existing");
    expect(await readdir(directory)).toEqual(["notes.txt"]);
  });

  it("leaves an existing destination intact after a connection loss", async () => {
    await writeFile(filePath, "original");
    const { body } = mockResponse();
    const download = fetchVault(vault, { ...object, filePath });
    body.write(Buffer.alloc(128 * 1024));
    body.destroy(new Error("Connection lost"));
    await expect(download).rejects.toThrow("Connection lost");
    expect(await readFile(filePath, "utf8")).toBe("original");
    expect(await readdir(directory)).toEqual(["notes.txt"]);
  });

  it("leaves someone else's file alone if the temporary name is already in use", async () => {
    const id = "00000000-0000-0000-0000-000000000000";
    const name = `.blinkdisk-${id}.tmp`;
    await writeFile(join(directory, name), "existing");
    vi.mocked(randomUUID).mockReturnValueOnce(id);
    const { body } = mockResponse();
    body.end("new contents");
    await expect(
      fetchVault(vault, { ...object, filePath }),
    ).rejects.toMatchObject({ code: "EEXIST" });
    expect(await readFile(join(directory, name), "utf8")).toBe("existing");
    expect(await readdir(directory)).toEqual([name]);
  });

  it("uses exclusive copies if the drive does not support hard links", async () => {
    const unsupported = Object.assign(new Error("Unsupported"), {
      code: "ENOTSUP",
    });
    vi.mocked(link).mockRejectedValue(unsupported);
    mockResponse().body.end("original");
    await fetchVault(vault, { ...object, filePath });
    mockResponse().body.end("replacement");
    await expect(
      fetchVault(vault, { ...object, filePath }),
    ).rejects.toMatchObject({ code: "EEXIST" });
    expect(await readFile(filePath, "utf8")).toBe("original");
    expect(await readdir(directory)).toEqual(["notes.txt"]);
  });
});

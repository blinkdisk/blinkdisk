import { CoreError } from "@blinkdisk/utils/error";
import { vaultApi } from "@desktop/lib/vault";

describe("vaultApi", () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

  afterEach(() => {
    vi.unstubAllGlobals();
    consoleError.mockClear();
  });

  afterAll(() => {
    consoleError.mockRestore();
  });

  it("preserves code-only error payloads on non-OK responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(JSON.stringify({ code: "NOT_FOUND" }), {
          status: 404,
        });
      }),
    );

    await expect(vaultApi().get("/mount")).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Request failed: 404",
    });
    await expect(vaultApi().get("/mount")).rejects.toBeInstanceOf(CoreError);
  });

  it.each([
    {
      status: 200,
      body: { error: "private-path", code: "PATH_NOT_FOUND" },
      expectedCode: "PATH_NOT_FOUND",
    },
    {
      status: 403,
      body: {
        message: "private-path",
        code: "private-provider-value",
        config: "private-password",
      },
      expectedCode: undefined,
    },
    { status: 500, body: "private-path", expectedCode: undefined },
  ])("exposes local details only to the caller for status $status", async ({
    status,
    body,
    expectedCode,
  }) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(typeof body === "string" ? body : JSON.stringify(body), {
            status,
          }),
      ),
    );
    await expect(
      vaultApi("private-vault").get("/api/v1/snapshots", {
        params: {
          path: "private-folder",
          host: "private-host",
          userName: "private-user",
        },
      }),
    ).rejects.toMatchObject({ message: "private-path" });
    expect(consoleError).toHaveBeenCalledWith("Core request failed", {
      method: "GET",
      status,
      code: expectedCode,
    });
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain("private");
  });

  it("keeps ordinary unmounted status silent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              code: "NOT_FOUND",
              error: "mount point not found",
            }),
            { status: 404 },
          ),
      ),
    );
    await expect(vaultApi().get("/mount")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(consoleError).not.toHaveBeenCalled();
  });
});

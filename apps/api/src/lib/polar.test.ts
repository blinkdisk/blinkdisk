import { getPolar, POLAR_API_VERSION } from "@api/lib/polar";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("getPolar", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("pins every request to the Polar API version", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
      Response.json(
        { error: "NotFound", detail: "Not found" },
        { status: 404 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const polar = getPolar("sandbox", "token");
    await polar.checkouts.get({ id: "checkout_1" }).catch(() => undefined);

    expect(fetchMock).toHaveBeenCalledOnce();
    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.headers.get("Polar-Version")).toBe(POLAR_API_VERSION);
    expect(request.headers.get("Authorization")).toBe("Bearer token");
  });
});

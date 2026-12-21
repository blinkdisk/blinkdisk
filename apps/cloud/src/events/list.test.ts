import type {
  ListObjectsCommand,
  ListObjectsCommandOutput,
} from "@aws-sdk/client-s3";
import { listBlobs } from "@cloud/events/list";

type SendList = (
  command: ListObjectsCommand,
) => Promise<Partial<ListObjectsCommandOutput>>;

function createVault() {
  const send = vi.fn<SendList>();
  const vault = { id: "vlt_1", bucket: "bucket", s3: { send } };

  return {
    send,
    list: (marker?: string) =>
      listBlobs(vault as never, { requestId: "req", prefix: "xn0_", marker }),
  };
}

describe("listBlobs", () => {
  it("continues a truncated index listing using the full last key when S3 omits NextMarker", async () => {
    const { send, list } = createVault();
    const contents = Array.from({ length: 1001 }, (_, i) => ({
      Key: `vlt_1/xn0_${String(i).padStart(4, "0")}`,
    }));
    send
      .mockResolvedValueOnce({
        IsTruncated: true,
        Contents: contents.slice(0, 1000),
      })
      .mockResolvedValueOnce({
        IsTruncated: false,
        Contents: contents.slice(1000),
      });

    const first = await list();
    expect(first.listingVersion).toBe(2);
    expect(first.blobs).toHaveLength(1000);
    expect(first.blobs?.at(-1)?.key).toBe("xn0_0999");
    expect(first.nextMarker).toBe("vlt_1/xn0_0999");

    const last = await list(first.nextMarker);
    expect(last.listingVersion).toBe(2);
    expect(send.mock.calls[1]?.[0].input).toEqual({
      Bucket: "bucket",
      Prefix: "vlt_1/xn0_",
      Marker: "vlt_1/xn0_0999",
      MaxKeys: 1000,
    });
    expect(last.blobs?.map((blob) => blob.key)).toEqual(["xn0_1000"]);
    expect(last.nextMarker).toBeUndefined();
  });

  it.each([
    true,
    undefined,
  ])("preserves NextMarker with IsTruncated=%s", async (isTruncated) => {
    const { send, list } = createVault();
    send.mockResolvedValueOnce({
      IsTruncated: isTruncated,
      NextMarker: "vlt_1/xn0_b",
      Contents: [{ Key: "vlt_1/xn0_a" }],
    });

    expect((await list()).nextMarker).toBe("vlt_1/xn0_b");
  });

  it("returns an empty final page when S3 omits Contents", async () => {
    const { send, list } = createVault();
    send.mockResolvedValueOnce({ IsTruncated: false });

    expect(await list()).toEqual({
      listingVersion: 2,
      blobs: [],
      nextMarker: undefined,
    });
  });

  it("stops at a complete page even when it contains 1000 objects", async () => {
    const { send, list } = createVault();
    send.mockResolvedValueOnce({
      IsTruncated: false,
      Contents: Array.from({ length: 1000 }, (_, i) => ({
        Key: `vlt_1/xn0_${i}`,
      })),
    });

    expect((await list()).nextMarker).toBeUndefined();
  });

  it.each([
    { contents: [] },
    { contents: [{ Key: "vlt_1/xn0_b" }] },
    { contents: [{ Key: "vlt_1/xn0_a" }] },
  ])("rejects a truncated page that cannot advance the marker ($contents)", async ({
    contents,
  }) => {
    const { send, list } = createVault();
    send.mockResolvedValueOnce({ IsTruncated: true, Contents: contents });

    expect(await list("vlt_1/xn0_b")).toEqual({ error: expect.any(String) });
  });
});

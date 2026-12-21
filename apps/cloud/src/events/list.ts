import { ListObjectsCommand } from "@aws-sdk/client-s3";
import { ZCloudListBlobs } from "@blinkdisk/schemas/cloud";
import type { Vault } from "@cloud/classes/vault";

export async function listBlobs(
  durableObject: InstanceType<typeof Vault>,
  data: unknown,
) {
  const {
    data: payload,
    error: parseError,
    success,
  } = ZCloudListBlobs.safeParse(data);

  if (!success)
    return { error: parseError.message || "Failed to validate payload" };

  const res = await durableObject.s3.send(
    new ListObjectsCommand({
      Bucket: durableObject.bucket,
      Prefix: `${durableObject.id}/${payload.prefix || ""}`,
      MaxKeys: 1000,
      ...(payload.marker && { Marker: payload.marker }),
    }),
  );

  let nextMarker: string | undefined;
  if (res.IsTruncated ?? Boolean(res.NextMarker)) {
    // ListObjects may omit NextMarker without a delimiter. The next request
    // needs the complete key, including the vault prefix.
    nextMarker = res.NextMarker || res.Contents?.at(-1)?.Key;
    if (!nextMarker || (payload.marker && nextMarker <= payload.marker))
      return { error: "Truncated blob listing did not advance" };
  }

  return {
    listingVersion: 2,
    nextMarker,
    blobs:
      res.Contents?.map((blob) => ({
        key: blob.Key?.slice(durableObject.id.length + 1),
        modified: blob.LastModified,
        size: blob.Size,
      })) || [],
  };
}

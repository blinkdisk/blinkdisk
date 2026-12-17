import {
  matchesVaultCoreId,
  normalizeVaultCoreId,
  vaultCoreId,
} from "./vault-core-id";

const bytes = `\0\xff\x80${"k".repeat(29)}`;
const uniqueID = btoa(bytes);

it.each([
  "vlt_123",
  "strg_legacy",
  "older id-123",
])("keeps the existing text ID %s", (id) => {
  expect(vaultCoreId(btoa(id))).toBe(id);
  expect(matchesVaultCoreId(id, btoa(id))).toBe(true);
  expect(normalizeVaultCoreId(id)).toBe(id);
});

it("encodes binary Kopia IDs losslessly and recognizes pre-existing byte strings", () => {
  const stored = vaultCoreId(uniqueID);
  expect(stored).toBe(`kopia:v1:${uniqueID}`);
  expect(normalizeVaultCoreId(stored)).toBe(stored);
  expect(normalizeVaultCoreId(bytes)).toBe(stored);
  expect(matchesVaultCoreId(stored, uniqueID)).toBe(true);
  expect(matchesVaultCoreId(bytes, uniqueID)).toBe(true);
  expect(matchesVaultCoreId(bytes, btoa(bytes.slice(1)))).toBe(false);
  expect(vaultCoreId(uniqueID.replace(/=+$/, ""))).toBe(stored);
});

it("distinguishes an ID containing the literal text of another encoded ID", () => {
  const stored = vaultCoreId(uniqueID);
  const other = btoa(stored);
  expect(vaultCoreId(other)).not.toBe(stored);
  expect(matchesVaultCoreId(stored, other)).toBe(false);
  expect(matchesVaultCoreId(vaultCoreId(other), uniqueID)).toBe(false);
  expect(normalizeVaultCoreId("kopia:v1:\0")).not.toContain("\0");
});

it.each([
  "",
  "  ",
  "*invalid*",
  btoa("x".repeat(245)),
])("rejects an empty, malformed or oversized repository ID", (id) => {
  expect(() => vaultCoreId(id)).toThrow(
    expect.objectContaining({ code: "STORAGE_UNREACHABLE" }),
  );
  expect(matchesVaultCoreId("existing", id)).toBe(false);
});

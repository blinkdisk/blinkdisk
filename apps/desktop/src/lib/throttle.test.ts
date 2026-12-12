import {
  convertThrottleFromCore,
  convertThrottleToCore,
  limitsChanged,
} from "@desktop/lib/throttle";

function expectValue<T>(value: T): NonNullable<T> {
  expect(value).not.toBeNull();
  expect(value).not.toBeUndefined();
  return value as NonNullable<T>;
}

describe("convertThrottleFromCore", () => {
  it("returns null for falsy input", () => {
    expect(convertThrottleFromCore(null)).toBeNull();
  });

  it("converts enabled upload and download speeds", () => {
    const result = convertThrottleFromCore({
      maxUploadSpeedBytesPerSecond: 1_000_000,
      maxDownloadSpeedBytesPerSecond: 5_000_000,
    });

    expect(result).toEqual({
      upload: {
        enabled: true,
        limit: { value: 8, unit: "Mbps" },
      },
      download: {
        enabled: true,
        limit: { value: 40, unit: "Mbps" },
      },
    });
  });

  it("sets enabled false when speeds are absent", () => {
    const result = convertThrottleFromCore({});

    expect(result).toEqual({
      upload: {
        enabled: false,
        limit: { value: 10, unit: "Mbps" },
      },
      download: {
        enabled: false,
        limit: { value: 10, unit: "Mbps" },
      },
    });
  });

  it("sets enabled false when speeds are zero", () => {
    const result = convertThrottleFromCore({
      maxUploadSpeedBytesPerSecond: 0,
      maxDownloadSpeedBytesPerSecond: 0,
    });

    expect(result).toEqual({
      upload: {
        enabled: false,
        limit: { value: 10, unit: "Mbps" },
      },
      download: {
        enabled: false,
        limit: { value: 10, unit: "Mbps" },
      },
    });
  });
});

describe("convertThrottleToCore", () => {
  it("includes speed when enabled", () => {
    const result = convertThrottleToCore({
      upload: {
        enabled: true,
        limit: { value: 10, unit: "Mbps" },
      },
      download: {
        enabled: true,
        limit: { value: 50, unit: "Mbps" },
      },
    });

    expect(result).toEqual({
      maxUploadSpeedBytesPerSecond: 1_250_000,
      maxDownloadSpeedBytesPerSecond: 6_250_000,
    });
  });

  it("sets undefined when disabled", () => {
    const result = convertThrottleToCore({
      upload: {
        enabled: false,
        limit: { value: 10, unit: "Mbps" },
      },
      download: {
        enabled: false,
        limit: { value: 50, unit: "Mbps" },
      },
    });

    expect(result).toEqual({
      maxUploadSpeedBytesPerSecond: undefined,
      maxDownloadSpeedBytesPerSecond: undefined,
    });
  });

  it("preserves unrelated limits and any newer changes to untouched rates", () => {
    const baseline = convertThrottleFromCore({
      maxUploadSpeedBytesPerSecond: 5_000_000,
      maxDownloadSpeedBytesPerSecond: 50_000,
    });
    const current = {
      maxUploadSpeedBytesPerSecond: 5_000_000,
      maxDownloadSpeedBytesPerSecond: 987_654.321,
      readsPerSecond: 11,
      writesPerSecond: 12,
      listsPerSecond: 9,
      concurrentReads: 4,
      concurrentWrites: 7,
    };
    const values = {
      ...baseline,
      upload: { ...baseline.upload, enabled: false },
    };
    expect(convertThrottleToCore(values, current, baseline)).toEqual({
      ...current,
      maxUploadSpeedBytesPerSecond: undefined,
    });
  });

  it("ignores disabled edits and equivalent changes of units", () => {
    const baseline = convertThrottleFromCore({
      maxUploadSpeedBytesPerSecond: 125_125,
    });
    expect(
      limitsChanged(
        {
          upload: { enabled: true, limit: { value: 1001, unit: "Kbps" } },
          download: {
            enabled: false,
            limit: { value: undefined, unit: "Mbps" },
          },
        },
        baseline,
      ),
    ).toBe(false);
  });

  it.each([
    undefined,
    0,
    -1,
    Number.NaN,
    Number.MAX_VALUE,
  ])("rejects an enabled rate of %s Mbps", (value) => {
    const values = convertThrottleFromCore({});
    values.upload = { enabled: true, limit: { unit: "Mbps", value } };
    expect(() => convertThrottleToCore(values)).toThrow();
  });

  it("permits an empty disabled rate and positive fractional values", () => {
    expect(
      convertThrottleToCore({
        upload: { enabled: false, limit: { value: undefined, unit: "Mbps" } },
        download: { enabled: true, limit: { value: 0.125, unit: "Mbps" } },
      }),
    ).toEqual({
      maxUploadSpeedBytesPerSecond: undefined,
      maxDownloadSpeedBytesPerSecond: 15_625,
    });
  });
});

describe("roundtrip", () => {
  it.each([
    0.125, 1, 123.8125, 125, 125_000, 125_125, 125_000_000, 1048576.123456789,
  ])("preserves exactly %s bytes/s when editing the other direction", (speed) => {
    const current = { maxUploadSpeedBytesPerSecond: speed };
    const values = convertThrottleFromCore(current);
    values.download = { enabled: true, limit: { unit: "bps", value: 1 } };
    expect(convertThrottleToCore(values, current)).toEqual({
      ...current,
      maxDownloadSpeedBytesPerSecond: 0.125,
    });
  });

  it("preserves values through core → UI → core", () => {
    const core = {
      maxUploadSpeedBytesPerSecond: 1_000_000,
      maxDownloadSpeedBytesPerSecond: 5_000_000,
    };

    const ui = expectValue(convertThrottleFromCore(core));
    const result = convertThrottleToCore(ui);

    expect(result).toEqual(core);
  });
});

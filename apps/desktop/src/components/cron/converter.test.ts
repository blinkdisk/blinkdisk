import { UNITS } from "@desktop/components/cron/constants";
import {
  formatValue,
  getClockFormat,
  getCronStringFromValues,
  readCronSelection,
} from "@desktop/components/cron/converter";

describe("reading a saved schedule", () => {
  it("displays shortcuts without replacing the stored expression", () => {
    expect(readCronSelection("@midnight", true)).toEqual(
      readCronSelection("0 0 * * *", false),
    );
    expect(readCronSelection("@midnight", false)).toBeNull();
  });

  it("parses a weekday schedule with several hours and minutes", () => {
    expect(readCronSelection("0,30 0,12 * * MON-FRI", true)).toMatchObject({
      period: "week",
      weekDays: [1, 2, 3, 4, 5],
      hours: [0, 12],
      minutes: [0, 30],
    });
  });

  it("does not display an invalid schedule as a daily one", () => {
    expect(readCronSelection("60 25 * * *", true)).toBeNull();
  });
});

describe("device clock preference", () => {
  it("honors the hour cycle even when day periods use a different alphabet", () => {
    expect(getClockFormat("ar-EG-u-hc-h12")).toBe("12-hour-clock");
    expect(getClockFormat("en-US-u-hc-h23")).toBe("24-hour-clock");
  });

  it.each([
    [0, "12AM", "00"],
    [12, "12PM", "12"],
    [23, "11PM", "23"],
  ] as const)("formats hour %i in either cycle", (hour, twelve, twentyFour) => {
    expect(formatValue(hour, UNITS[1], false, false, "12-hour-clock")).toBe(
      twelve,
    );
    expect(formatValue(hour, UNITS[1], false, false, "24-hour-clock")).toBe(
      twentyFour,
    );
  });
});

describe("getCronStringFromValues", () => {
  it('period "minute" returns all wildcards', () => {
    expect(
      getCronStringFromValues(
        "minute",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
      ),
    ).toBe("* * * * *");
  });

  it('period "hour" with minutes produces correct cron', () => {
    expect(
      getCronStringFromValues(
        "hour",
        undefined,
        undefined,
        undefined,
        undefined,
        [0, 30],
        undefined,
        undefined,
      ),
    ).toBe("0,30 * * * *");
  });

  it('period "day" with hours and minutes produces correct cron', () => {
    expect(
      getCronStringFromValues(
        "day",
        undefined,
        undefined,
        undefined,
        [9],
        [0],
        undefined,
        undefined,
      ),
    ).toBe("0 9 * * *");
  });

  it('period "week" with weekDays, hours, and minutes produces correct cron', () => {
    expect(
      getCronStringFromValues(
        "week",
        undefined,
        undefined,
        [1, 2, 3, 4, 5],
        [8],
        [0],
        undefined,
        undefined,
      ),
    ).toBe("0 8 * * 1-5");
  });

  it('period "month" with monthDays, hours, and minutes produces correct cron', () => {
    expect(
      getCronStringFromValues(
        "month",
        undefined,
        [1],
        undefined,
        [0],
        [0],
        undefined,
        undefined,
      ),
    ).toBe("0 0 1 * *");
  });

  it('period "year" with all fields produces correct cron', () => {
    expect(
      getCronStringFromValues(
        "year",
        [1],
        [1],
        undefined,
        [0],
        [0],
        undefined,
        undefined,
      ),
    ).toBe("0 0 1 1 *");
  });

  it('period "reboot" returns @reboot', () => {
    expect(
      getCronStringFromValues(
        "reboot",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
      ),
    ).toBe("@reboot");
  });

  it("uses interval representation for evenly spaced minutes", () => {
    expect(
      getCronStringFromValues(
        "hour",
        undefined,
        undefined,
        undefined,
        undefined,
        [0, 15, 30, 45],
        undefined,
        undefined,
      ),
    ).toBe("*/15 * * * *");
  });

  it("uses range representation for consecutive hours", () => {
    expect(
      getCronStringFromValues(
        "day",
        undefined,
        undefined,
        undefined,
        [9, 10, 11, 12, 13],
        [0],
        undefined,
        undefined,
      ),
    ).toBe("0 9-13 * * *");
  });
});

describe("formatValue", () => {
  it("formats a basic number", () => {
    expect(formatValue(5, UNITS[0])).toBe("5");
  });

  it("adds leading zero when enabled", () => {
    expect(formatValue(5, UNITS[0], false, true)).toBe("05");
  });

  it("formats 12-hour clock PM", () => {
    expect(formatValue(14, UNITS[1], false, false, "12-hour-clock")).toBe(
      "2PM",
    );
  });

  it("formats 12-hour clock AM", () => {
    expect(formatValue(9, UNITS[1], false, false, "12-hour-clock")).toBe("9AM");
  });

  it("humanizes months", () => {
    expect(formatValue(1, UNITS[3], true)).toBe("JAN");
  });

  it("humanizes weekdays", () => {
    expect(formatValue(0, UNITS[4], true)).toBe("SUN");
  });
});

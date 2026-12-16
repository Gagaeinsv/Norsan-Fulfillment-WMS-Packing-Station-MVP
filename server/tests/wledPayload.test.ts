import { describe, it, expect } from "vitest";
import { buildWledRangePayload } from "../../src/services/p2lClient";

describe("WLED Pick-to-Light Payload Builder", () => {
  it("turns all LEDs off when ranges are empty", () => {
    expect(buildWledRangePayload([], 60)).toEqual([0, 60, "000000"]);
  });

  it("returns empty array when ledCount is zero or negative", () => {
    expect(buildWledRangePayload([{ start: 0, end: 5, color: "00FF00" }], 0)).toEqual([]);
    expect(buildWledRangePayload([{ start: 0, end: 5, color: "00FF00" }], -10)).toEqual([]);
  });

  it("builds exact green slot range and dark gaps", () => {
    expect(
      buildWledRangePayload(
        [
          { start: 0, end: 4, color: "#00ff00" },
          { start: 12, end: 18, color: "00FF00" },
        ],
        30,
      ),
    ).toEqual([
      0, 5, "00FF00",
      5, 12, "000000",
      12, 19, "00FF00",
      19, 30, "000000",
    ]);
  });

  it("normalizes reversed ranges for serpentine shelf wiring", () => {
    expect(
      buildWledRangePayload([{ start: 25, end: 20, color: "00FF00" }], 30),
    ).toEqual([
      0, 20, "000000",
      20, 26, "00FF00",
      26, 30, "000000",
    ]);
  });

  it("clamps out-of-bounds indices cleanly", () => {
    expect(
      buildWledRangePayload([{ start: -3, end: 99, color: "FF0000" }], 10),
    ).toEqual([0, 10, "FF0000"]);
  });

  it("handles overlapping ranges deterministically", () => {
    expect(
      buildWledRangePayload(
        [
          { start: 2, end: 6, color: "00FF00" },
          { start: 5, end: 8, color: "FF0000" },
        ],
        10,
      ),
    ).toEqual([
      0, 2, "000000",
      2, 5, "00FF00",
      5, 9, "FF0000",
      9, 10, "000000",
    ]);
  });
});

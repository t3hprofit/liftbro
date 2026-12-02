import { describe, expect, it } from "vitest";
import {
  formatDistance,
  formatSeconds,
  formatSet,
  partsToSeconds,
  secondsToParts,
} from "./format";

describe("durations", () => {
  it("formats seconds compactly", () => {
    expect(formatSeconds(45)).toBe("45s");
    expect(formatSeconds(60)).toBe("1:00");
    expect(formatSeconds(90)).toBe("1:30");
    expect(formatSeconds(3725)).toBe("1:02:05");
    expect(formatSeconds(-3)).toBe("0s");
  });

  it("splits seconds into min / sec boxes and back", () => {
    expect(secondsToParts(3600)).toEqual({ min: "60", sec: "" });
    expect(secondsToParts(45)).toEqual({ min: "", sec: "45" });
    expect(secondsToParts(1935)).toEqual({ min: "32", sec: "15" });
    expect(secondsToParts(undefined)).toEqual({ min: "", sec: "" });
    expect(partsToSeconds({ min: "60", sec: "" })).toBe(3600);
    expect(partsToSeconds({ min: "", sec: "45" })).toBe(45);
    expect(partsToSeconds({ min: " 32 ", sec: "15" })).toBe(1935);
    expect(partsToSeconds({ min: "0", sec: "90" })).toBe(90);
    expect(partsToSeconds({ min: "", sec: "" })).toBeUndefined();
    expect(partsToSeconds({ min: "0", sec: "0" })).toBeNull();
    expect(partsToSeconds({ min: "1.5", sec: "" })).toBeNull();
    expect(partsToSeconds({ min: "abc", sec: "" })).toBeNull();
  });

  it("formats a set by how it was logged", () => {
    expect(formatSet({ weight: 135, reps: 8 })).toBe("135×8");
    expect(formatSet({ weight: 0, reps: 0, seconds: 75 })).toBe("1:15");
  });
});

describe("cardio", () => {
  it("formats distance and cardio entries", () => {
    expect(formatDistance(2.85)).toBe("2.85 mi");
    expect(formatDistance(3)).toBe("3 mi");
    expect(formatSet({ weight: 0, reps: 0, seconds: 1935, distance: 2.85, calories: 64 })).toBe(
      "32:15 · 2.85 mi · 64 cal"
    );
    expect(formatSet({ weight: 0, reps: 0, distance: 1 })).toBe("1 mi");
  });
});

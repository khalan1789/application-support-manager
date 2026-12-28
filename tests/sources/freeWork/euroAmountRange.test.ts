import { describe, expect, it } from "vitest";
import { parseEuroAmountRange } from "../../../packages/sources/src/freeWork/euroAmountRange.ts";

describe("parseEuroAmountRange", () => {
  it("reads a range of thousands", () => {
    expect(parseEuroAmountRange("40k-61k €")).toEqual({ minimum: 40_000, maximum: 61_000 });
  });

  it("reads a single amount of thousands as a range with equal bounds", () => {
    expect(parseEuroAmountRange("36k €")).toEqual({ minimum: 36_000, maximum: 36_000 });
  });

  it("reads a range of plain amounts", () => {
    expect(parseEuroAmountRange("400-570 €")).toEqual({ minimum: 400, maximum: 570 });
  });

  it("reads a single plain amount", () => {
    expect(parseEuroAmountRange("700 €")).toEqual({ minimum: 700, maximum: 700 });
  });

  it("reads decimal thousands written with a comma or a dot", () => {
    expect(parseEuroAmountRange("42,5k-47.5k €")).toEqual({ minimum: 42_500, maximum: 47_500 });
  });

  it("tolerates spaces around the numbers and the dash", () => {
    expect(parseEuroAmountRange(" 40 k - 61 k € ")).toEqual({ minimum: 40_000, maximum: 61_000 });
  });

  it("returns undefined for a text without a euro amount", () => {
    expect(parseEuroAmountRange("Selon profil")).toBeUndefined();
    expect(parseEuroAmountRange("500 $")).toBeUndefined();
  });
});

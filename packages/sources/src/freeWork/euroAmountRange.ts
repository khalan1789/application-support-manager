import type { AmountRange } from "../../../core/src/offers/offer.ts";

const AMOUNT_PATTERN = "(\\d+(?:[.,]\\d+)?)\\s*(k?)";
const EURO_RANGE_PATTERN = new RegExp(`^${AMOUNT_PATTERN}(?:\\s*-\\s*${AMOUNT_PATTERN})?\\s*€$`, "i");

function toAmount(numberText: string, thousandsMarker: string): number {
  const amount = Number.parseFloat(numberText.replace(",", "."));
  return thousandsMarker === "" ? amount : Math.round(amount * 1000);
}

export function parseEuroAmountRange(amountText: string): AmountRange | undefined {
  const rangeMatch = EURO_RANGE_PATTERN.exec(amountText.trim());
  const [, minimumText, minimumMarker, maximumText, maximumMarker] = rangeMatch ?? [];
  if (minimumText === undefined || minimumMarker === undefined) {
    return undefined;
  }
  const minimum = toAmount(minimumText, minimumMarker);
  const maximum = maximumText === undefined ? minimum : toAmount(maximumText, maximumMarker ?? "");
  return { minimum, maximum };
}

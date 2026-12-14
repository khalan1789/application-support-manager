import type { CriterionMode } from "../criteria/criterionMode.ts";
import { normalizeText } from "../text/normalizeText.ts";

export type { CriterionMode };

export type ExcludedKeyword = { keyword: string; mode: CriterionMode };

export type TitlePrefilterResult =
  | { isRejected: true; rejectionKeyword: string }
  | { isRejected: false; penalizingKeywords: string[] };

const WORD_CHARACTER_PATTERN = /[\p{L}\p{N}+#]/u;

function isWordCharacter(character: string | undefined): boolean {
  return character !== undefined && WORD_CHARACTER_PATTERN.test(character);
}

function containsWholeWord(normalizedTitle: string, normalizedKeyword: string): boolean {
  if (normalizedKeyword === "") {
    return false;
  }
  let searchStart = 0;
  while (searchStart <= normalizedTitle.length) {
    const matchStart = normalizedTitle.indexOf(normalizedKeyword, searchStart);
    if (matchStart === -1) {
      return false;
    }
    const characterBefore = normalizedTitle[matchStart - 1];
    const characterAfter = normalizedTitle[matchStart + normalizedKeyword.length];
    if (!isWordCharacter(characterBefore) && !isWordCharacter(characterAfter)) {
      return true;
    }
    searchStart = matchStart + 1;
  }
  return false;
}

export class TitlePrefilter {
  private readonly normalizedKeywords: readonly { original: string; normalized: string; mode: CriterionMode }[];

  constructor(excludedKeywords: readonly ExcludedKeyword[]) {
    this.normalizedKeywords = excludedKeywords.map((excludedKeyword) => ({
      original: excludedKeyword.keyword,
      normalized: normalizeText(excludedKeyword.keyword),
      mode: excludedKeyword.mode,
    }));
  }

  evaluate(title: string): TitlePrefilterResult {
    const normalizedTitle = normalizeText(title);
    const matchedKeywords = this.normalizedKeywords.filter((configuredKeyword) =>
      containsWholeWord(normalizedTitle, configuredKeyword.normalized),
    );

    const firstBlockingKeyword = matchedKeywords.find((matchedKeyword) => matchedKeyword.mode === "blocking");
    if (firstBlockingKeyword !== undefined) {
      return { isRejected: true, rejectionKeyword: firstBlockingKeyword.original };
    }
    return {
      isRejected: false,
      penalizingKeywords: matchedKeywords.map((matchedKeyword) => matchedKeyword.original),
    };
  }
}

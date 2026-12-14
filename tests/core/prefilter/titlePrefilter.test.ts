import { describe, expect, it } from "vitest";
import { TitlePrefilter, type ExcludedKeyword } from "../../../packages/core/src/prefilter/titlePrefilter.ts";

function blocking(keyword: string): ExcludedKeyword {
  return { keyword, mode: "blocking" };
}

function preference(keyword: string): ExcludedKeyword {
  return { keyword, mode: "preference" };
}

describe("TitlePrefilter", () => {
  it("keeps a title that contains no excluded keyword", () => {
    const prefilter = new TitlePrefilter([blocking("Commercial"), preference("PHP")]);

    const result = prefilter.evaluate("Développeur TypeScript");

    expect(result).toEqual({ isRejected: false, penalizingKeywords: [] });
  });

  it("rejects a title containing a blocking keyword and reports that keyword as the reason", () => {
    const prefilter = new TitlePrefilter([blocking("Stage")]);

    const result = prefilter.evaluate("Stage - Développeur web");

    expect(result).toEqual({ isRejected: true, rejectionKeyword: "Stage" });
  });

  it("ignores case and accents when matching", () => {
    const prefilter = new TitlePrefilter([blocking("Reseau"), blocking("alternance")]);

    const titles = ["Ingénieur RÉSEAU", "ALTERNANCE développeur"];

    expect(titles.map((title) => prefilter.evaluate(title).isRejected)).toEqual([true, true]);
  });

  it("matches whole words only, never part of a word", () => {
    const prefilter = new TitlePrefilter([blocking("Java"), blocking("Lead")]);

    const titles = ["Développeur JavaScript", "Leader technique front"];

    expect(titles.map((title) => prefilter.evaluate(title).isRejected)).toEqual([false, false]);
  });

  it("matches a whole word surrounded by punctuation", () => {
    const prefilter = new TitlePrefilter([blocking("Java")]);

    const titles = ["Développeur Java/Spring", "Développeur (Java)", "Java, Kotlin - Backend"];

    expect(titles.map((title) => prefilter.evaluate(title).isRejected)).toEqual([true, true, true]);
  });

  it("matches a multi-word keyword only as a complete phrase", () => {
    const prefilter = new TitlePrefilter([blocking("Chef de projet")]);

    const titles = ["Chef de projet SI", "Chef de produit digital"];

    expect(titles.map((title) => prefilter.evaluate(title).isRejected)).toEqual([true, false]);
  });

  it('matches keywords containing symbols such as "C++", "C#" and ".NET"', () => {
    const prefilter = new TitlePrefilter([blocking("C++"), blocking("C#"), blocking(".NET")]);

    const titles = ["Développeur C++/Qt", "Développeur C# senior", "Développeur .NET Core"];

    expect(titles.map((title) => prefilter.evaluate(title).isRejected)).toEqual([true, true, true]);
  });

  it('does not treat "C++" or "C#" as the whole word "C"', () => {
    const prefilter = new TitlePrefilter([blocking("C")]);

    const titles = ["Développeur C++", "Développeur C#", "Développeur C embarqué"];

    expect(titles.map((title) => prefilter.evaluate(title).isRejected)).toEqual([false, false, true]);
  });

  it("keeps a title containing a preference keyword but reports it as penalizing", () => {
    const prefilter = new TitlePrefilter([preference("PHP")]);

    const result = prefilter.evaluate("Développeur PHP / Symfony");

    expect(result).toEqual({ isRejected: false, penalizingKeywords: ["PHP"] });
  });

  it("reports every preference keyword found in the title", () => {
    const prefilter = new TitlePrefilter([preference("PHP"), preference("Symfony"), preference("Angular")]);

    const result = prefilter.evaluate("Développeur PHP / Symfony");

    expect(result).toEqual({ isRejected: false, penalizingKeywords: ["PHP", "Symfony"] });
  });

  it("rejects when a blocking keyword is found, even if preference keywords are found too", () => {
    const prefilter = new TitlePrefilter([preference("PHP"), blocking("Stage")]);

    const result = prefilter.evaluate("Stage développeur PHP");

    expect(result).toEqual({ isRejected: true, rejectionKeyword: "Stage" });
  });
});

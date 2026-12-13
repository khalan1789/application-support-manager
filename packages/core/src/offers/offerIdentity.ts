const GENDER_MARKER_PATTERN = /(?:-\s*)?\(?\b(?:h\/f|f\/h|m\/w|m\/f|f\/m)\b\)?/g;
const LEGAL_SUFFIX_PATTERN = /\s(?:sasu|sas|sa|sarl|eurl|snc)$/;

export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeTitle(title: string): string {
  return normalizeText(normalizeText(title).replace(GENDER_MARKER_PATTERN, " "));
}

export function normalizeCompanyName(companyName: string): string {
  return normalizeText(normalizeText(companyName).replace(LEGAL_SUFFIX_PATTERN, " "));
}

export function buildOfferIdentityKey(offer: { title: string; companyName: string; city: string }): string {
  return [normalizeCompanyName(offer.companyName), normalizeTitle(offer.title), normalizeText(offer.city)].join("|");
}

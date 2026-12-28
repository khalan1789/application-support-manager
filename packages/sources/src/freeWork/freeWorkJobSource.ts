import type { JobSource } from "../../../core/src/collection/jobSource.ts";
import type {
  CollectedOffer,
  ContractType,
  RemoteWorkPolicy,
} from "../../../core/src/offers/offer.ts";
import type { HttpClient } from "../http/httpClient.ts";
import { parseNuxtPayload } from "../nuxt/nuxtPayload.ts";
import { htmlToPlainText } from "../text/htmlToPlainText.ts";
import { parseEuroAmountRange } from "./euroAmountRange.ts";

export type FreeWorkJobSourceSettings = {
  httpClient: HttpClient;
  /** One search per query, for example "typescript" or "react node". */
  searchQueries: string[];
  /** Upper bound of result pages read for each query. */
  maximumPageCount: number;
};

const SEARCH_RESULTS_KEY = "jobs-search-/fr/tech-it/jobs";
const SOURCE_NAME = "free-work";

const CONTRACT_TYPE_BY_FREE_WORK_CODE = new Map<string, ContractType>([
  ["contractor", "freelance"],
  ["permanent", "permanent"],
  ["fixed-term", "fixed_term"],
]);

const REMOTE_WORK_POLICY_BY_FREE_WORK_CODE = new Map<string, RemoteWorkPolicy>([
  ["full", "full_remote"],
  ["partial", "hybrid"],
  ["none", "on_site"],
]);

type SearchResults = { jobs: unknown[]; totalItems: number };

function isRecord(candidate: unknown): candidate is Record<string, unknown> {
  return typeof candidate === "object" && candidate !== null && !Array.isArray(candidate);
}

function readText(candidate: unknown): string | undefined {
  return typeof candidate === "string" ? candidate : undefined;
}

function readNestedText(candidate: unknown, propertyName: string): string | undefined {
  return isRecord(candidate) ? readText(candidate[propertyName]) : undefined;
}

function extractSearchResults(pageHtml: string): SearchResults {
  const payload = parseNuxtPayload(pageHtml);
  const payloadData = isRecord(payload) ? payload["data"] : undefined;
  const searchResults = isRecord(payloadData) ? payloadData[SEARCH_RESULTS_KEY] : undefined;
  if (!isRecord(searchResults) || !Array.isArray(searchResults["jobs"])) {
    throw new Error("The Free-Work payload holds no search results");
  }
  const totalItems = searchResults["totalItems"];
  return {
    jobs: searchResults["jobs"] as unknown[],
    totalItems: typeof totalItems === "number" ? totalItems : 0,
  };
}

function extractCity(job: Record<string, unknown>): string {
  const locationLabel = readNestedText(job["location"], "label") ?? "";
  return (locationLabel.split(",")[0] ?? "").trim();
}

function extractContractTypes(job: Record<string, unknown>): ContractType[] {
  const contractCodes = Array.isArray(job["contracts"]) ? (job["contracts"] as unknown[]) : [];
  const contractTypes: ContractType[] = [];
  for (const contractCode of contractCodes) {
    const contractType = typeof contractCode === "string" ? CONTRACT_TYPE_BY_FREE_WORK_CODE.get(contractCode) : undefined;
    if (contractType !== undefined) {
      contractTypes.push(contractType);
    }
  }
  return contractTypes;
}

/** Free-Work writes a no-break space before the euro sign. */
function normalizeSpaces(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function buildCompensationRawText(annualSalary: string | undefined, dailySalary: string | undefined): string | undefined {
  const compensationParts: string[] = [];
  if (annualSalary !== undefined) {
    compensationParts.push(`${normalizeSpaces(annualSalary)} par an`);
  }
  if (dailySalary !== undefined) {
    compensationParts.push(`${normalizeSpaces(dailySalary)} par jour`);
  }
  return compensationParts.length === 0 ? undefined : compensationParts.join(", ");
}

function buildOfferUrl(job: Record<string, unknown>): string {
  const jobCategorySlug = readNestedText(job["job"], "slug") ?? "";
  const jobSlug = readText(job["slug"]) ?? "";
  return `https://www.free-work.com/fr/tech-it/job-mission/${jobCategorySlug}/${jobSlug}`;
}

function mapJobToOffer(job: Record<string, unknown>): CollectedOffer {
  const annualSalary = readText(job["annualSalary"]);
  const dailySalary = readText(job["dailySalary"]);
  const collectedOffer: CollectedOffer = {
    title: (readText(job["title"]) ?? "").trim(),
    companyName: readNestedText(job["company"], "name") ?? "",
    city: extractCity(job),
    channel: {
      sourceName: SOURCE_NAME,
      url: buildOfferUrl(job),
      publishedAt: new Date(readText(job["publishedAt"]) ?? Number.NaN),
    },
  };

  const contractTypes = extractContractTypes(job);
  if (contractTypes.length > 0) {
    collectedOffer.contractTypes = contractTypes;
  }
  const yearlySalary = annualSalary === undefined ? undefined : parseEuroAmountRange(annualSalary);
  if (yearlySalary !== undefined) {
    collectedOffer.yearlySalary = yearlySalary;
  }
  const dailyRate = dailySalary === undefined ? undefined : parseEuroAmountRange(dailySalary);
  if (dailyRate !== undefined) {
    collectedOffer.dailyRate = dailyRate;
  }
  const compensationRawText = buildCompensationRawText(annualSalary, dailySalary);
  if (compensationRawText !== undefined) {
    collectedOffer.compensationRawText = compensationRawText;
  }
  const remoteWorkCode = readText(job["remoteMode"]);
  const remoteWorkPolicy = remoteWorkCode === undefined ? undefined : REMOTE_WORK_POLICY_BY_FREE_WORK_CODE.get(remoteWorkCode);
  if (remoteWorkPolicy !== undefined) {
    collectedOffer.remoteWorkPolicy = remoteWorkPolicy;
  }
  const descriptionHtml = readText(job["description"]);
  if (descriptionHtml !== undefined) {
    collectedOffer.description = htmlToPlainText(descriptionHtml);
  }
  return collectedOffer;
}

function buildSearchUrl(searchQuery: string, pageNumber: number): string {
  return `https://www.free-work.com/fr/tech-it/jobs?query=${encodeURIComponent(searchQuery)}&page=${String(pageNumber)}`;
}

export class FreeWorkJobSource implements JobSource {
  readonly name = SOURCE_NAME;
  private readonly settings: FreeWorkJobSourceSettings;

  constructor(settings: FreeWorkJobSourceSettings) {
    this.settings = settings;
  }

  async fetchOffers(): Promise<CollectedOffer[]> {
    const collectedOffers: CollectedOffer[] = [];
    for (const searchQuery of this.settings.searchQueries) {
      collectedOffers.push(...(await this.fetchQueryOffers(searchQuery)));
    }
    return collectedOffers;
  }

  private async fetchQueryOffers(searchQuery: string): Promise<CollectedOffer[]> {
    const queryOffers: CollectedOffer[] = [];
    for (let pageNumber = 1; pageNumber <= this.settings.maximumPageCount; pageNumber++) {
      const pageHtml = await this.settings.httpClient.getText(buildSearchUrl(searchQuery, pageNumber));
      const searchResults = extractSearchResults(pageHtml);
      for (const job of searchResults.jobs) {
        if (isRecord(job)) {
          queryOffers.push(mapJobToOffer(job));
        }
      }
      if (searchResults.jobs.length === 0 || queryOffers.length >= searchResults.totalItems) {
        break;
      }
    }
    return queryOffers;
  }
}

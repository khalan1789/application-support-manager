import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FreeWorkJobSource } from "../../../packages/sources/src/freeWork/freeWorkJobSource.ts";
import type { HttpClient } from "../../../packages/sources/src/http/httpClient.ts";

const SEARCH_URL_PREFIX = "https://www.free-work.com/fr/tech-it/jobs?query=";

function readFixture(fixtureFileName: string): string {
  return readFileSync(new URL(`./__fixtures__/${fixtureFileName}`, import.meta.url), "utf8");
}

const SVELTE_SINGLE_PAGE_HTML = readFixture("searchSvelteSinglePage.html");
const TYPESCRIPT_PAGE_HTML = readFixture("searchTypescriptPage1.html");
const ELIXIR_NO_RESULT_HTML = readFixture("searchElixirNoResult.html");

/** Serves a recorded page for every URL that starts with a known prefix, and records each requested URL. */
class FixtureHttpClient implements HttpClient {
  readonly requestedUrls: string[] = [];
  private readonly pageHtmlByUrlPrefix: Map<string, string>;

  constructor(pageHtmlByUrlPrefix: Map<string, string>) {
    this.pageHtmlByUrlPrefix = pageHtmlByUrlPrefix;
  }

  getText(url: string): Promise<string> {
    this.requestedUrls.push(url);
    for (const [urlPrefix, pageHtml] of this.pageHtmlByUrlPrefix) {
      if (url.startsWith(urlPrefix)) {
        return Promise.resolve(pageHtml);
      }
    }
    return Promise.reject(new Error(`No recorded page for ${url}`));
  }
}

function buildSource(searchQueries: string[], pageHtmlByUrlPrefix: Map<string, string>, maximumPageCount = 5) {
  const httpClient = new FixtureHttpClient(pageHtmlByUrlPrefix);
  const jobSource = new FreeWorkJobSource({ httpClient, searchQueries, maximumPageCount });
  return { httpClient, jobSource };
}

describe("FreeWorkJobSource", () => {
  it("is named free-work", () => {
    const { jobSource } = buildSource(["svelte"], new Map());

    expect(jobSource.name).toBe("free-work");
  });

  it("requests the first search page of a query and returns its offers", async () => {
    const { httpClient, jobSource } = buildSource(
      ["svelte"],
      new Map([[`${SEARCH_URL_PREFIX}svelte`, SVELTE_SINGLE_PAGE_HTML]]),
    );

    const collectedOffers = await jobSource.fetchOffers();

    expect(httpClient.requestedUrls).toEqual(["https://www.free-work.com/fr/tech-it/jobs?query=svelte&page=1"]);
    expect(collectedOffers).toHaveLength(5);
  });

  it("maps an offer with a salary, a daily rate, several contracts and hybrid work", async () => {
    const { jobSource } = buildSource(["svelte"], new Map([[`${SEARCH_URL_PREFIX}svelte`, SVELTE_SINGLE_PAGE_HTML]]));

    const [firstOffer] = await jobSource.fetchOffers();

    expect(firstOffer).toMatchObject({
      title: "Expert Svelte - Développeur Front-End Senior Expérience dans les médias requise",
      companyName: "ematiss",
      city: "Paris",
      contractTypes: ["freelance", "permanent"],
      yearlySalary: { minimum: 40_000, maximum: 45_000 },
      dailyRate: { minimum: 450, maximum: 500 },
      compensationRawText: "40k-45k € par an, 450-500 € par jour",
      remoteWorkPolicy: "hybrid",
      channel: {
        sourceName: "free-work",
        url: "https://www.free-work.com/fr/tech-it/job-mission/developpeur-front-end-javascript-node-react-angular-vue/expert-svelte-developpeur-front-end-senior-experience-dans-les-medias-requise",
        publishedAt: new Date("2026-12-21T00:45:29+01:00"),
      },
    });
    expect(firstOffer?.description).toMatch(
      /^Contexte de la mission :\nDans le cadre du développement et de l’évolution d’applications web/,
    );
  });

  it("maps on-site work and an offer that only gives a daily rate", async () => {
    const { jobSource } = buildSource(["svelte"], new Map([[`${SEARCH_URL_PREFIX}svelte`, SVELTE_SINGLE_PAGE_HTML]]));

    const collectedOffers = await jobSource.fetchOffers();
    const onSiteOffer = collectedOffers.find((collectedOffer) => collectedOffer.companyName === "Insitoo Freelances");

    expect(onSiteOffer).toMatchObject({
      city: "Lille",
      contractTypes: ["freelance"],
      dailyRate: { minimum: 400, maximum: 470 },
      compensationRawText: "400-470 € par jour",
      remoteWorkPolicy: "on_site",
    });
    expect(onSiteOffer).not.toHaveProperty("yearlySalary");
  });

  it("leaves the compensation unknown when the offer gives none", async () => {
    const { jobSource } = buildSource(["svelte"], new Map([[`${SEARCH_URL_PREFIX}svelte`, SVELTE_SINGLE_PAGE_HTML]]));

    const collectedOffers = await jobSource.fetchOffers();
    const offerWithoutCompensation = collectedOffers.find((collectedOffer) => collectedOffer.companyName === "ESENCA");

    expect(offerWithoutCompensation).toBeDefined();
    expect(offerWithoutCompensation).not.toHaveProperty("yearlySalary");
    expect(offerWithoutCompensation).not.toHaveProperty("dailyRate");
    expect(offerWithoutCompensation).not.toHaveProperty("compensationRawText");
  });

  it("maps fixed-term contracts and leaves an absent remote work mode unknown", async () => {
    const { jobSource } = buildSource(
      ["typescript"],
      new Map([[`${SEARCH_URL_PREFIX}typescript`, TYPESCRIPT_PAGE_HTML]]),
      1,
    );

    const collectedOffers = await jobSource.fetchOffers();
    const offerWithThreeContracts = collectedOffers.find(
      (collectedOffer) => collectedOffer.companyName === "EDC DIGITAL-IT",
    );

    expect(offerWithThreeContracts?.contractTypes).toEqual(["freelance", "permanent", "fixed_term"]);
    expect(offerWithThreeContracts).not.toHaveProperty("remoteWorkPolicy");
  });

  it("keeps an offer whose company is not disclosed, with an empty company name", async () => {
    const { jobSource } = buildSource(
      ["typescript"],
      new Map([[`${SEARCH_URL_PREFIX}typescript`, TYPESCRIPT_PAGE_HTML]]),
      1,
    );

    const collectedOffers = await jobSource.fetchOffers();
    const anonymousOffer = collectedOffers.find(
      (collectedOffer) => collectedOffer.title === "Développeur(se) Fullstack Rust & Typescript F/H",
    );

    expect(anonymousOffer).toMatchObject({
      companyName: "",
      city: "Strasbourg",
      yearlySalary: { minimum: 36_000, maximum: 36_000 },
      compensationRawText: "36k € par an",
      contractTypes: ["permanent"],
    });
  });

  it("trims the spaces around titles", async () => {
    const { jobSource } = buildSource(
      ["typescript"],
      new Map([[`${SEARCH_URL_PREFIX}typescript`, TYPESCRIPT_PAGE_HTML]]),
      1,
    );

    const collectedOffers = await jobSource.fetchOffers();

    expect(collectedOffers.map((collectedOffer) => collectedOffer.title)).toContain(
      "Développeur Full-Stack _ TypeScript NestJS Vue.js",
    );
  });

  it("follows the next pages until the maximum page count is reached", async () => {
    const { httpClient, jobSource } = buildSource(
      ["typescript"],
      new Map([[`${SEARCH_URL_PREFIX}typescript`, TYPESCRIPT_PAGE_HTML]]),
      3,
    );

    const collectedOffers = await jobSource.fetchOffers();

    expect(httpClient.requestedUrls).toEqual([
      "https://www.free-work.com/fr/tech-it/jobs?query=typescript&page=1",
      "https://www.free-work.com/fr/tech-it/jobs?query=typescript&page=2",
      "https://www.free-work.com/fr/tech-it/jobs?query=typescript&page=3",
    ]);
    expect(collectedOffers).toHaveLength(48);
  });

  it("stops once every result of the query has been read", async () => {
    const { httpClient, jobSource } = buildSource(
      ["svelte"],
      new Map([[`${SEARCH_URL_PREFIX}svelte`, SVELTE_SINGLE_PAGE_HTML]]),
      5,
    );

    await jobSource.fetchOffers();

    expect(httpClient.requestedUrls).toHaveLength(1);
  });

  it("returns no offer for a query without results", async () => {
    const { httpClient, jobSource } = buildSource(
      ["elixir"],
      new Map([[`${SEARCH_URL_PREFIX}elixir`, ELIXIR_NO_RESULT_HTML]]),
    );

    const collectedOffers = await jobSource.fetchOffers();

    expect(collectedOffers).toEqual([]);
    expect(httpClient.requestedUrls).toHaveLength(1);
  });

  it("runs every query in turn and encodes the query in the URL", async () => {
    const { httpClient, jobSource } = buildSource(
      ["svelte", "vue.js & nuxt"],
      new Map([
        [`${SEARCH_URL_PREFIX}svelte`, SVELTE_SINGLE_PAGE_HTML],
        [`${SEARCH_URL_PREFIX}vue.js%20%26%20nuxt`, ELIXIR_NO_RESULT_HTML],
      ]),
    );

    const collectedOffers = await jobSource.fetchOffers();

    expect(httpClient.requestedUrls).toEqual([
      "https://www.free-work.com/fr/tech-it/jobs?query=svelte&page=1",
      "https://www.free-work.com/fr/tech-it/jobs?query=vue.js%20%26%20nuxt&page=1",
    ]);
    expect(collectedOffers).toHaveLength(5);
  });

  it("fails when the page has no Nuxt payload", async () => {
    const { jobSource } = buildSource(
      ["svelte"],
      new Map([[`${SEARCH_URL_PREFIX}svelte`, "<html><body>Maintenance</body></html>"]]),
    );

    await expect(jobSource.fetchOffers()).rejects.toThrow(/__NUXT_DATA__/);
  });

  it("fails when the payload holds no search results", async () => {
    const pageWithoutSearchResults =
      '<html><body><script type="application/json" id="__NUXT_DATA__">[{"data":1},{}]</script></body></html>';
    const { jobSource } = buildSource(["svelte"], new Map([[`${SEARCH_URL_PREFIX}svelte`, pageWithoutSearchResults]]));

    await expect(jobSource.fetchOffers()).rejects.toThrow(/search results/);
  });
});

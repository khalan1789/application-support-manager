import { describe, expect, it } from "vitest";
import type { Clock } from "../../../packages/core/src/time/clock.ts";
import type { HttpResponse, HttpTransport } from "../../../packages/sources/src/http/httpTransport.ts";
import { PoliteHttpClient } from "../../../packages/sources/src/http/politeHttpClient.ts";
import type { Sleeper } from "../../../packages/sources/src/http/sleeper.ts";

const USER_AGENT = "application-support-manager/0.1 (personal job search tool)";
const MINIMUM_DELAY_MS = 3_000;

type RecordedRequest = { url: string; userAgent: string | undefined };

/** Answers each URL with a scripted response (or a network failure) and records every request. */
class ScriptedTransport implements HttpTransport {
  readonly requests: RecordedRequest[] = [];
  private readonly responseByUrl: Map<string, HttpResponse | Error>;

  constructor(responseByUrl: Map<string, HttpResponse | Error>) {
    this.responseByUrl = responseByUrl;
  }

  get(url: string, headers: Record<string, string>): Promise<HttpResponse> {
    this.requests.push({ url, userAgent: headers["User-Agent"] });
    const scriptedResponse = this.responseByUrl.get(url) ?? { status: 404, body: "Not found" };
    return scriptedResponse instanceof Error ? Promise.reject(scriptedResponse) : Promise.resolve(scriptedResponse);
  }

  requestedUrls(): string[] {
    return this.requests.map((recordedRequest) => recordedRequest.url);
  }
}

/** A clock that only moves when the client sleeps or when a test advances it. */
class FakeTime implements Clock, Sleeper {
  readonly sleepDurationsMs: number[] = [];
  private currentTimeMs = Date.parse("2026-12-28T09:00:00Z");

  now(): Date {
    return new Date(this.currentTimeMs);
  }

  sleep(durationMs: number): Promise<void> {
    this.sleepDurationsMs.push(durationMs);
    this.currentTimeMs += durationMs;
    return Promise.resolve();
  }

  advance(durationMs: number): void {
    this.currentTimeMs += durationMs;
  }
}

function okResponse(body: string): HttpResponse {
  return { status: 200, body };
}

function buildClient(responseByUrl: Map<string, HttpResponse | Error>) {
  const transport = new ScriptedTransport(responseByUrl);
  const fakeTime = new FakeTime();
  const httpClient = new PoliteHttpClient({
    transport,
    clock: fakeTime,
    sleeper: fakeTime,
    userAgent: USER_AGENT,
    minimumDelayMs: MINIMUM_DELAY_MS,
  });
  return { transport, fakeTime, httpClient };
}

describe("PoliteHttpClient", () => {
  it("reads the robots.txt of the site before the page, and sends its user agent with both requests", async () => {
    const { transport, httpClient } = buildClient(
      new Map([
        ["https://www.free-work.com/robots.txt", okResponse("User-agent: *\nDisallow: /login")],
        ["https://www.free-work.com/fr/tech-it/jobs?query=react&page=1", okResponse("<html>jobs</html>")],
      ]),
    );

    const pageHtml = await httpClient.getText("https://www.free-work.com/fr/tech-it/jobs?query=react&page=1");

    expect(pageHtml).toBe("<html>jobs</html>");
    expect(transport.requests).toEqual([
      { url: "https://www.free-work.com/robots.txt", userAgent: USER_AGENT },
      { url: "https://www.free-work.com/fr/tech-it/jobs?query=react&page=1", userAgent: USER_AGENT },
    ]);
  });

  it("reads the robots.txt of a site only once", async () => {
    const { transport, httpClient } = buildClient(
      new Map([
        ["https://jobs.example.com/robots.txt", okResponse("User-agent: *\nDisallow:")],
        ["https://jobs.example.com/page-1", okResponse("first")],
        ["https://jobs.example.com/page-2", okResponse("second")],
      ]),
    );

    await httpClient.getText("https://jobs.example.com/page-1");
    await httpClient.getText("https://jobs.example.com/page-2");

    expect(transport.requestedUrls()).toEqual([
      "https://jobs.example.com/robots.txt",
      "https://jobs.example.com/page-1",
      "https://jobs.example.com/page-2",
    ]);
  });

  it("reads the robots.txt of each site", async () => {
    const { transport, httpClient } = buildClient(
      new Map([
        ["https://first.example.com/robots.txt", okResponse("")],
        ["https://first.example.com/jobs", okResponse("first")],
        ["https://second.example.com/robots.txt", okResponse("")],
        ["https://second.example.com/jobs", okResponse("second")],
      ]),
    );

    await httpClient.getText("https://first.example.com/jobs");
    await httpClient.getText("https://second.example.com/jobs");

    expect(transport.requestedUrls()).toEqual([
      "https://first.example.com/robots.txt",
      "https://first.example.com/jobs",
      "https://second.example.com/robots.txt",
      "https://second.example.com/jobs",
    ]);
  });

  it("refuses a page that robots.txt disallows, without requesting it", async () => {
    const { transport, httpClient } = buildClient(
      new Map([["https://jobs.example.com/robots.txt", okResponse("User-agent: *\nDisallow: /*?")]]),
    );

    await expect(httpClient.getText("https://jobs.example.com/search?query=react")).rejects.toThrow(/robots\.txt/);
    expect(transport.requestedUrls()).toEqual(["https://jobs.example.com/robots.txt"]);
  });

  it("allows every page when the site has no robots.txt", async () => {
    const { httpClient } = buildClient(
      new Map([
        ["https://jobs.example.com/robots.txt", { status: 404, body: "Not found" }],
        ["https://jobs.example.com/jobs", okResponse("jobs")],
      ]),
    );

    await expect(httpClient.getText("https://jobs.example.com/jobs")).resolves.toBe("jobs");
  });

  it("refuses every page of a site whose robots.txt answers with a server error", async () => {
    const { transport, httpClient } = buildClient(
      new Map([
        ["https://jobs.example.com/robots.txt", { status: 503, body: "Unavailable" }],
        ["https://jobs.example.com/jobs", okResponse("jobs")],
      ]),
    );

    await expect(httpClient.getText("https://jobs.example.com/jobs")).rejects.toThrow(/robots\.txt/);
    expect(transport.requestedUrls()).toEqual(["https://jobs.example.com/robots.txt"]);
  });

  it("refuses every page of a site whose robots.txt cannot be reached", async () => {
    const { transport, httpClient } = buildClient(
      new Map<string, HttpResponse | Error>([
        ["https://jobs.example.com/robots.txt", new Error("getaddrinfo ENOTFOUND")],
        ["https://jobs.example.com/jobs", okResponse("jobs")],
      ]),
    );

    await expect(httpClient.getText("https://jobs.example.com/jobs")).rejects.toThrow(/robots\.txt/);
    expect(transport.requestedUrls()).toEqual(["https://jobs.example.com/robots.txt"]);
  });

  it("waits the minimum delay between two requests to the same site", async () => {
    const { fakeTime, httpClient } = buildClient(
      new Map([
        ["https://jobs.example.com/robots.txt", okResponse("")],
        ["https://jobs.example.com/page-1", okResponse("first")],
        ["https://jobs.example.com/page-2", okResponse("second")],
      ]),
    );

    await httpClient.getText("https://jobs.example.com/page-1");
    await httpClient.getText("https://jobs.example.com/page-2");

    expect(fakeTime.sleepDurationsMs).toEqual([MINIMUM_DELAY_MS, MINIMUM_DELAY_MS]);
  });

  it("only waits for the part of the delay that has not elapsed yet", async () => {
    const { fakeTime, httpClient } = buildClient(
      new Map([
        ["https://jobs.example.com/robots.txt", okResponse("")],
        ["https://jobs.example.com/page-1", okResponse("first")],
        ["https://jobs.example.com/page-2", okResponse("second")],
        ["https://jobs.example.com/page-3", okResponse("third")],
      ]),
    );

    await httpClient.getText("https://jobs.example.com/page-1");
    fakeTime.advance(1_000);
    await httpClient.getText("https://jobs.example.com/page-2");
    fakeTime.advance(5_000);
    await httpClient.getText("https://jobs.example.com/page-3");

    expect(fakeTime.sleepDurationsMs).toEqual([MINIMUM_DELAY_MS, 2_000]);
  });

  it("uses the crawl delay of robots.txt when it is longer than the minimum delay", async () => {
    const { fakeTime, httpClient } = buildClient(
      new Map([
        ["https://jobs.example.com/robots.txt", okResponse("User-agent: *\nCrawl-delay: 10")],
        ["https://jobs.example.com/jobs", okResponse("jobs")],
      ]),
    );

    await httpClient.getText("https://jobs.example.com/jobs");

    expect(fakeTime.sleepDurationsMs).toEqual([10_000]);
  });

  it("does not make a site wait for the requests sent to another site", async () => {
    const { fakeTime, httpClient } = buildClient(
      new Map([
        ["https://first.example.com/robots.txt", okResponse("")],
        ["https://first.example.com/jobs", okResponse("first")],
        ["https://second.example.com/robots.txt", okResponse("")],
        ["https://second.example.com/jobs", okResponse("second")],
      ]),
    );

    await httpClient.getText("https://first.example.com/jobs");
    await httpClient.getText("https://second.example.com/jobs");

    expect(fakeTime.sleepDurationsMs).toEqual([MINIMUM_DELAY_MS, MINIMUM_DELAY_MS]);
  });

  it("fails with the status code when the page answers with an error", async () => {
    const { httpClient } = buildClient(
      new Map([
        ["https://jobs.example.com/robots.txt", okResponse("")],
        ["https://jobs.example.com/jobs", { status: 429, body: "Too many requests" }],
      ]),
    );

    await expect(httpClient.getText("https://jobs.example.com/jobs")).rejects.toThrow(/429/);
  });
});

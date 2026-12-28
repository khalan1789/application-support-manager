import type { Clock } from "../../../core/src/time/clock.ts";
import type { HttpClient } from "./httpClient.ts";
import type { HttpTransport } from "./httpTransport.ts";
import { RobotsRules } from "./robotsRules.ts";
import type { Sleeper } from "./sleeper.ts";

export type PoliteHttpClientSettings = {
  transport: HttpTransport;
  clock: Clock;
  sleeper: Sleeper;
  /** Sent with every request; its product token (before "/") selects the robots.txt group. */
  userAgent: string;
  /** Smallest wait between two requests to the same site; a longer robots.txt crawl delay wins. */
  minimumDelayMs: number;
};

function isSuccess(status: number): boolean {
  return status >= 200 && status < 300;
}

function isServerError(status: number): boolean {
  return status >= 500;
}

/** Fetches public pages while honouring robots.txt and a delay between requests to the same site. */
export class PoliteHttpClient implements HttpClient {
  private readonly settings: PoliteHttpClientSettings;
  private readonly robotsRulesByOrigin = new Map<string, RobotsRules>();
  private readonly lastRequestTimeMsByOrigin = new Map<string, number>();

  constructor(settings: PoliteHttpClientSettings) {
    this.settings = settings;
  }

  async getText(url: string): Promise<string> {
    const parsedUrl = new URL(url);
    const origin = `${parsedUrl.protocol}//${parsedUrl.host}`;
    const robotsRules = await this.robotsRulesOf(origin);
    if (!robotsRules.isAllowed(parsedUrl.pathname + parsedUrl.search)) {
      throw new Error(`Request to ${url} refused: disallowed by robots.txt`);
    }
    const response = await this.politeGet(origin, url, robotsRules.crawlDelaySeconds);
    if (!isSuccess(response.status)) {
      throw new Error(`Request to ${url} failed with status ${String(response.status)}`);
    }
    return response.body;
  }

  private async robotsRulesOf(origin: string): Promise<RobotsRules> {
    const cachedRules = this.robotsRulesByOrigin.get(origin);
    if (cachedRules !== undefined) {
      return cachedRules;
    }
    const fetchedRules = await this.fetchRobotsRules(origin);
    this.robotsRulesByOrigin.set(origin, fetchedRules);
    return fetchedRules;
  }

  private async fetchRobotsRules(origin: string): Promise<RobotsRules> {
    try {
      const response = await this.politeGet(origin, `${origin}/robots.txt`, undefined);
      if (isSuccess(response.status)) {
        return RobotsRules.parse(response.body, this.userAgentToken());
      }
      return isServerError(response.status) ? RobotsRules.disallowAll() : RobotsRules.allowAll();
    } catch {
      return RobotsRules.disallowAll();
    }
  }

  private userAgentToken(): string {
    return this.settings.userAgent.split("/")[0]?.trim() ?? "";
  }

  private async politeGet(origin: string, url: string, crawlDelaySeconds: number | undefined) {
    await this.waitForTurn(origin, crawlDelaySeconds);
    this.lastRequestTimeMsByOrigin.set(origin, this.settings.clock.now().getTime());
    return this.settings.transport.get(url, { "User-Agent": this.settings.userAgent });
  }

  private async waitForTurn(origin: string, crawlDelaySeconds: number | undefined): Promise<void> {
    const lastRequestTimeMs = this.lastRequestTimeMsByOrigin.get(origin);
    if (lastRequestTimeMs === undefined) {
      return;
    }
    const requiredDelayMs = Math.max(this.settings.minimumDelayMs, (crawlDelaySeconds ?? 0) * 1000);
    const elapsedMs = this.settings.clock.now().getTime() - lastRequestTimeMs;
    const remainingWaitMs = requiredDelayMs - elapsedMs;
    if (remainingWaitMs > 0) {
      await this.settings.sleeper.sleep(remainingWaitMs);
    }
  }
}

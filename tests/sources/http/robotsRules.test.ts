import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RobotsRules } from "../../../packages/sources/src/http/robotsRules.ts";

const USER_AGENT_TOKEN = "application-support-manager";

function parseRobots(robotsLines: string[]): RobotsRules {
  return RobotsRules.parse(robotsLines.join("\n"), USER_AGENT_TOKEN);
}

describe("RobotsRules", () => {
  it("allows every path when the file is empty", () => {
    const robotsRules = RobotsRules.parse("", USER_AGENT_TOKEN);

    expect(robotsRules.isAllowed("/fr/tech-it/jobs?query=typescript")).toBe(true);
  });

  it("disallows the paths that start with a disallowed prefix of the generic group", () => {
    const robotsRules = parseRobots(["User-agent: *", "Disallow: /login"]);

    expect(robotsRules.isAllowed("/login")).toBe(false);
    expect(robotsRules.isAllowed("/login/reset")).toBe(false);
    expect(robotsRules.isAllowed("/jobs")).toBe(true);
  });

  it("allows everything when the disallow value is empty", () => {
    const robotsRules = parseRobots(["User-agent: *", "Disallow:"]);

    expect(robotsRules.isAllowed("/jobs")).toBe(true);
  });

  it("follows the group of its own user agent instead of the generic group, whatever the case", () => {
    const robotsRules = parseRobots([
      "User-agent: *",
      "Disallow: /",
      "",
      "User-agent: Application-Support-Manager",
      "Disallow: /private",
    ]);

    expect(robotsRules.isAllowed("/jobs")).toBe(true);
    expect(robotsRules.isAllowed("/private/page")).toBe(false);
  });

  it("ignores the groups written for other robots, even without a blank line between groups", () => {
    const robotsRules = parseRobots([
      "User-agent: *",
      "Disallow: /login",
      "User-agent: ClaudeBot",
      "Disallow: /",
      "User-agent: MJ12bot",
      "Disallow: /",
    ]);

    expect(robotsRules.isAllowed("/jobs")).toBe(true);
    expect(robotsRules.isAllowed("/login")).toBe(false);
  });

  it("applies a group shared by several user agents", () => {
    const robotsRules = parseRobots(["User-agent: SomeBot", "User-agent: *", "Disallow: /search"]);

    expect(robotsRules.isAllowed("/search/results")).toBe(false);
  });

  it("lets the longest matching rule win, and an allow rule win a tie", () => {
    const robotsRules = parseRobots([
      "User-agent: *",
      "Disallow: /search",
      "Allow: /search/public",
      "Disallow: /tie",
      "Allow: /tie",
    ]);

    expect(robotsRules.isAllowed("/search/private")).toBe(false);
    expect(robotsRules.isAllowed("/search/public/page")).toBe(true);
    expect(robotsRules.isAllowed("/tie")).toBe(true);
  });

  it("supports the * wildcard and the $ end anchor", () => {
    const robotsRules = parseRobots(["User-agent: *", "Disallow: /*?", "Disallow: /*.pdf$"]);

    expect(robotsRules.isAllowed("/fr/jobs?query=react")).toBe(false);
    expect(robotsRules.isAllowed("/fr/jobs")).toBe(true);
    expect(robotsRules.isAllowed("/files/resume.pdf")).toBe(false);
    expect(robotsRules.isAllowed("/files/resume.pdf.html")).toBe(true);
  });

  it("ignores comments, unknown lines and the case of directive names", () => {
    const robotsRules = parseRobots([
      "# Robots policy",
      "USER-AGENT: * # every robot",
      "Sitemap: https://example.com/sitemap.xml",
      "DISALLOW: /admin # back office",
    ]);

    expect(robotsRules.isAllowed("/admin")).toBe(false);
    expect(robotsRules.isAllowed("/jobs")).toBe(true);
  });

  it("reads the crawl delay of the applicable group", () => {
    const robotsRules = parseRobots(["User-agent: OtherBot", "Crawl-delay: 30", "", "User-agent: *", "Crawl-delay: 2"]);

    expect(robotsRules.crawlDelaySeconds).toBe(2);
  });

  it("has no crawl delay when the applicable group sets none", () => {
    const robotsRules = parseRobots(["User-agent: *", "Disallow: /login"]);

    expect(robotsRules.crawlDelaySeconds).toBeUndefined();
  });

  it("builds rules that allow or disallow everything", () => {
    expect(RobotsRules.allowAll().isAllowed("/anything")).toBe(true);
    expect(RobotsRules.disallowAll().isAllowed("/anything")).toBe(false);
  });

  it("reads the recorded Free-Work robots.txt", () => {
    const robotsText = readFileSync(new URL("./__fixtures__/freeWorkRobots.txt", import.meta.url), "utf8");

    const robotsRules = RobotsRules.parse(robotsText, USER_AGENT_TOKEN);

    expect(robotsRules.isAllowed("/fr/tech-it/jobs?query=typescript&page=1")).toBe(true);
    expect(robotsRules.isAllowed("/fr/tech-it/job-mission/developpeur-fullstack/some-offer")).toBe(true);
    expect(robotsRules.isAllowed("/login")).toBe(false);
    expect(robotsRules.crawlDelaySeconds).toBeUndefined();
  });
});

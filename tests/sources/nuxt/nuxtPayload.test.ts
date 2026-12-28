import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseNuxtPayload } from "../../../packages/sources/src/nuxt/nuxtPayload.ts";

function buildPageWithPayload(serializedPayload: string): string {
  return `<html><body><div id="__nuxt"></div><script type="application/json" data-nuxt-data="nuxt-app" data-ssr="true" id="__NUXT_DATA__">${serializedPayload}</script></body></html>`;
}

describe("parseNuxtPayload", () => {
  it("rebuilds objects and arrays from the flat list of indexes", () => {
    const pageHtml = buildPageWithPayload('[{"data":1},{"title":2,"tags":3},"Developer",[2,4],"TypeScript"]');

    expect(parseNuxtPayload(pageHtml)).toEqual({
      "data": { title: "Developer", tags: ["Developer", "TypeScript"] },
    });
  });

  it("unwraps the reactive and ref wrappers added by Nuxt", () => {
    const pageHtml = buildPageWithPayload(
      '[["ShallowReactive",1],{"data":2,"state":5},["Reactive",3],{"count":7},12,["Ref",6],"ready",["ShallowRef",4]]',
    );

    expect(parseNuxtPayload(pageHtml)).toEqual({ "data": { count: 12 }, state: "ready" });
  });

  it("restores dates", () => {
    const pageHtml = buildPageWithPayload('[{"publishedAt":1},["Date","2026-12-21T00:45:29+01:00"]]');

    expect(parseNuxtPayload(pageHtml)).toEqual({ publishedAt: new Date("2026-12-21T00:45:29+01:00") });
  });

  it("turns the -1 index into undefined", () => {
    const pageHtml = buildPageWithPayload('[{"remoteMode":-1,"title":1},"Developer"]');

    expect(parseNuxtPayload(pageHtml)).toEqual({ title: "Developer" });
  });

  it("shares one rebuilt value between every place that references the same index", () => {
    const pageHtml = buildPageWithPayload('[{"first":1,"second":1},{"name":2},"Acme"]');

    const rebuiltPayload = parseNuxtPayload(pageHtml) as { first: unknown; second: unknown };

    expect(rebuiltPayload.first).toBe(rebuiltPayload.second);
  });

  it("throws when the page has no Nuxt payload", () => {
    expect(() => parseNuxtPayload("<html><body><p>Maintenance</p></body></html>")).toThrow(/__NUXT_DATA__/);
  });

  it("reads the payload of a recorded Free-Work search page", () => {
    const pageHtml = readFileSync(
      new URL("../freeWork/__fixtures__/searchTypescriptPage1.html", import.meta.url),
      "utf8",
    );

    const rebuiltPayload = parseNuxtPayload(pageHtml) as {
      "data": Record<string, { totalItems: number; jobs: unknown[] }>;
    };

    const searchResults = rebuiltPayload.data["jobs-search-/fr/tech-it/jobs"];
    expect(searchResults?.totalItems).toBe(178);
    expect(searchResults?.jobs).toHaveLength(16);
  });
});

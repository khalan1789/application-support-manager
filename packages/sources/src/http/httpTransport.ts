export type HttpResponse = { status: number; body: string };

/** Raw network access, with no politeness rule: only the PoliteHttpClient uses it. */
export interface HttpTransport {
  get(url: string, headers: Record<string, string>): Promise<HttpResponse>;
}

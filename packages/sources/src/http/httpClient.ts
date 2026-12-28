/** Fetches public pages; the implementation is responsible for robots.txt and the delay between requests. */
export interface HttpClient {
  getText(url: string): Promise<string>;
}

import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

type WorkerEvent = {
  request: { url: string; method: string; mode: string };
  respondWith: (response: Promise<Response>) => void;
  waitUntil: (work: Promise<unknown>) => void;
};

async function worker(online: boolean) {
  const listeners = new Map<string, (event: WorkerEvent) => void>();
  const cached = new Response("offline scorebook", { status: 200 });
  const fetcher = vi.fn(async () => { throw new Error("Network unavailable"); });
  runInNewContext(await readFile("public/sw.js", "utf8"), {
    self: {
      navigator: { onLine: online },
      location: { origin: "https://cricket.test" },
      addEventListener: (type: string, handler: (event: WorkerEvent) => void) => listeners.set(type, handler),
    },
    URL, Response, AbortSignal,
    fetch: fetcher,
    caches: { match: async () => cached },
  });
  const navigate = (mode = "navigate", url = "https://cricket.test/") => {
    let response: Promise<Response> | undefined;
    listeners.get("fetch")!({ request: { url, method: "GET", mode }, respondWith: result => { response = result; }, waitUntil: () => {} });
    return response;
  };
  return { navigate, fetcher };
}

describe("offline service worker", () => {
  it("returns the cached shell immediately when offline without a network request", async () => {
    const app = await worker(false);
    const response = await app.navigate();
    expect(await response?.text()).toBe("offline scorebook");
    expect(app.fetcher).not.toHaveBeenCalled();
  });
  it("recovers the cached shell when an online navigation fails", async () => {
    const app = await worker(true);
    expect(await (await app.navigate())?.text()).toBe("offline scorebook");
    expect(app.fetcher).toHaveBeenCalledOnce();
  });
  it("serves cached scripts offline and never intercepts archive requests", async () => {
    const app = await worker(false);
    expect(await (await app.navigate("cors", "https://cricket.test/_next/static/app.js"))?.text()).toBe("offline scorebook");
    expect(app.navigate("cors", "https://cricket.test/api/matches")).toBeUndefined();
    expect(app.fetcher).not.toHaveBeenCalled();
  });
});
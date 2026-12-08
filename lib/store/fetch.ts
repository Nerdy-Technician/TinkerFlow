import { assertRequestAllowed } from "../runner/ssrf";

export type FetchedText = { status: number; contentType: string; text: string; url: string };

export class FetchTooLargeError extends Error {}

const maxRedirects = 4;

export async function guardedFetchText(
  url: string,
  options: { allowPrivateNetwork: boolean; headers?: Record<string, string>; maxBytes?: number; timeoutMs?: number; fetchImpl?: typeof fetch; resolve?: (hostname: string) => Promise<string> },
): Promise<FetchedText> {
  const maxBytes = options.maxBytes ?? 20 * 1024 * 1024;
  const fetchImpl = options.fetchImpl ?? fetch;
  let current = new URL(url);
  const firstOrigin = current.origin;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    await assertRequestAllowed({ requestUrl: current.href, baseUrl: current.origin, allowPrivateNetwork: options.allowPrivateNetwork, resolve: options.resolve });
    const response = await fetchImpl(current, {
      redirect: "manual",
      headers: { accept: "application/json, application/yaml, text/yaml, */*", ...(current.origin === firstOrigin ? options.headers : {}) },
      signal: AbortSignal.timeout(options.timeoutMs ?? 15_000),
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      current = new URL(location, current);
      continue;
    }
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) throw new FetchTooLargeError(`The response is larger than ${Math.round(maxBytes / 1048576)} MB.`);
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel();
          throw new FetchTooLargeError(`The response is larger than ${Math.round(maxBytes / 1048576)} MB.`);
        }
        chunks.push(value);
      }
    }
    return { status: response.status, contentType: response.headers.get("content-type") ?? "", text: Buffer.concat(chunks).toString("utf8"), url: current.href };
  }
  throw new Error("Too many redirects.");
}

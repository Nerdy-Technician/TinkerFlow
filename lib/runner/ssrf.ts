import { isIP } from "node:net";

export class RequestBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RequestBlockedError";
  }
}

export function isMetadataAddress(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, "");
  return normalized === "169.254.169.254" || normalized === "fd00:ec2::254";
}

export function isLinkLocalAddress(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, "");
  return normalized.startsWith("169.254.") || normalized.startsWith("fe80:");
}

export function isPrivateAddress(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, "");
  if (normalized === "::1" || normalized.startsWith("127.")) return true;
  if (normalized.startsWith("10.") || normalized.startsWith("192.168.")) return true;
  const match = /^172\.(\d+)\./.exec(normalized);
  if (match) {
    const second = Number(match[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return normalized.startsWith("fc") || normalized.startsWith("fd");
}

export async function assertRequestAllowed(options: {
  requestUrl: string;
  baseUrl: string;
  allowPrivateNetwork: boolean;
  resolve?: (hostname: string) => Promise<string>;
}): Promise<void> {
  let request: URL;
  let base: URL;
  try {
    request = new URL(options.requestUrl);
    base = new URL(options.baseUrl);
  } catch {
    throw new RequestBlockedError("URL is invalid");
  }
  if (request.protocol !== "http:" && request.protocol !== "https:") {
    throw new RequestBlockedError("Only http and https requests are allowed");
  }
  if (request.origin !== base.origin) {
    throw new RequestBlockedError("Request host does not match the integration base URL");
  }

  const basePath = base.pathname.replace(/\/$/, "");
  if (basePath && request.pathname !== basePath && !request.pathname.startsWith(`${basePath}/`)) {
    throw new RequestBlockedError("Request path is outside the integration base URL");
  }

  const ip = isIP(request.hostname)
    ? request.hostname
    : await (options.resolve ?? defaultResolve)(request.hostname);

  if (isMetadataAddress(ip) || isLinkLocalAddress(ip)) {
    throw new RequestBlockedError("Link-local and metadata addresses are blocked");
  }
  if (!options.allowPrivateNetwork && isPrivateAddress(ip)) {
    throw new RequestBlockedError("Private network addresses are blocked for this integration");
  }
}

async function defaultResolve(hostname: string): Promise<string> {
  const dns = await import("node:dns/promises");
  const result = await dns.lookup(hostname);
  return result.address;
}

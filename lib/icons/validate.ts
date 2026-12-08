const slugPattern = /^[a-z0-9][a-z0-9._-]{0,80}$/i;
const formats = ["svg", "png", "webp"] as const;
export type IconFormat = (typeof formats)[number];
export type IconCatalog = "dashboard" | "selfh";

export function catalogIconUrl(source: IconCatalog, slug: string, format: string): string {
  if (!slugPattern.test(slug)) throw new Error("That icon name is not valid.");
  if (!formats.includes(format as IconFormat)) throw new Error("That icon format is not valid.");
  const file = `${slug}.${format}`;
  if (source === "dashboard") {
    return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/${format}/${file}`;
  }
  if (source === "selfh") {
    return `https://cdn.jsdelivr.net/gh/selfhst/icons@main/${format}/${file}`;
  }
  throw new Error("Choose Dashboard Icons or selfh.st.");
}

export function assertIconUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2000) throw new Error("Paste an icon URL.");
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("That icon URL is not valid.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Icon URLs must start with http or https.");
  if (url.username || url.password) throw new Error("That icon URL is not valid.");
  if (!url.hostname) throw new Error("That icon URL is not valid.");
  return url.toString();
}

const raster = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

export function inspectIconUpload(bytes: Buffer, reportedType: string): string {
  if (bytes.length === 0) throw new Error("Choose an image file.");
  if (bytes.length > 512 * 1024) throw new Error("Icon must be 512KB or smaller.");
  const sniffed = sniff(bytes);
  const mime = sniffed ?? (reportedType === "image/svg+xml" ? null : reportedType);
  if (mime === "image/svg+xml" || (!sniffed && looksLikeSvg(bytes))) {
    const text = bytes.toString("utf8");
    if (/<script|javascript:|on[a-z]+\s*=|<foreignObject|<iframe|<embed/i.test(text)) {
      throw new Error("That SVG includes active content.");
    }
    return "image/svg+xml";
  }
  if (mime && raster.includes(mime as (typeof raster)[number])) return mime;
  throw new Error("Use a PNG, JPEG, WebP, GIF, or SVG.");
}

function sniff(bytes: Buffer): string | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 6 && bytes.subarray(0, 6).toString("ascii") === "GIF87a") return "image/gif";
  if (bytes.length >= 6 && bytes.subarray(0, 6).toString("ascii") === "GIF89a") return "image/gif";
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return null;
}

function looksLikeSvg(bytes: Buffer) {
  const start = bytes.subarray(0, 200).toString("utf8").trimStart().toLowerCase();
  return start.startsWith("<svg") || (start.startsWith("<?xml") && start.includes("<svg"));
}

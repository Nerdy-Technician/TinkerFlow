import { createHash } from "node:crypto";

export function gravatarUrl(email: string, size = 80): string {
  const hash = createHash("md5").update(email.trim().toLowerCase()).digest("hex");
  return `https://www.gravatar.com/avatar/${hash}?s=${size}&d=identicon`;
}

export function httpsPicture(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2000) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function profileImage(user: { id: string; email: string; avatarUrl?: string | null; hasUpload?: boolean }): string {
  const remote = httpsPicture(user.avatarUrl);
  if (remote) return remote;
  if (user.hasUpload) return `/api/users/${user.id}/avatar`;
  return gravatarUrl(user.email);
}

export function inspectAvatar(bytes: Buffer): string {
  if (bytes.length === 0) throw new Error("Choose an image.");
  if (bytes.length > 512 * 1024) throw new Error("Profile pictures must be 512KB or smaller.");
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 6 && (bytes.subarray(0, 6).toString("ascii") === "GIF87a" || bytes.subarray(0, 6).toString("ascii") === "GIF89a")) return "image/gif";
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  throw new Error("Use a PNG, JPEG, WebP, or GIF.");
}

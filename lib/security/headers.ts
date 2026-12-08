const rasterTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export function buildCsp(nonce: string, dev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // React Flow and Tailwind set inline styles at runtime.
    "style-src 'self' 'unsafe-inline'",
    // App icons come from icon CDNs, and OIDC avatars from the identity provider.
    "img-src 'self' blob: data: https:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function securityHeaders(): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };
}

// Uploaded pictures are served only as raster images. Anything else is a download,
// so a crafted SVG or HTML upload can't run script on this origin.
export function safeImageHeaders(mime: string): Record<string, string> {
  const base = {
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  };
  if (rasterTypes.has(mime)) return { ...base, "Content-Type": mime };
  return { ...base, "Content-Type": "application/octet-stream", "Content-Disposition": "attachment" };
}

export function oauthCallbackUrl(origin = process.env.AUTH_URL || "http://localhost:3000") {
  return new URL("/api/oauth/callback", origin).toString();
}

export const oauthCookie = {
  name: "tinkerflow_oauth",
  options: (origin = process.env.AUTH_URL || "http://localhost:3000") => ({
    httpOnly: true,
    sameSite: "lax" as const,
    secure: origin.startsWith("https:"),
    path: "/api/oauth",
    maxAge: 600,
  }),
};

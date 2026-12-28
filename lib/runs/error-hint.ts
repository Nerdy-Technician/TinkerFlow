export type ErrorHint = { text: string; fix: "credential" | "app" | "workflow" | null };

const rules: { test: RegExp; hint: ErrorHint }[] = [
  { test: /\b(401|403)\b|unauthori[sz]ed|forbidden|invalid (api )?(key|token)|authentication/i, hint: { text: "The app refused the credential. Check it is current and has access.", fix: "credential" } },
  { test: /no credential|missing credential|needs a credential/i, hint: { text: "No credential is set for this step.", fix: "credential" } },
  { test: /\b429\b|too many requests|rate limit/i, hint: { text: "The app is rate limiting. Lower the app's requests per second or add retries.", fix: "app" } },
  { test: /private network|ssrf|not allowed to reach/i, hint: { text: "The address is on a private network. Allow private networks on the app or step.", fix: "app" } },
  { test: /ENOTFOUND|EAI_AGAIN|getaddrinfo/i, hint: { text: "The host name did not resolve. Check the app's base URL.", fix: "app" } },
  { test: /ECONNREFUSED|ECONNRESET|EHOSTUNREACH|socket hang up|fetch failed/i, hint: { text: "Could not connect. Check the base URL and that the app is up.", fix: "app" } },
  { test: /certificate|self[- ]signed|CERT_|SSL|TLS/i, hint: { text: "The TLS certificate was not trusted. Check the base URL's certificate.", fix: "app" } },
  { test: /timed? ?out|timeout|ETIMEDOUT|aborted/i, hint: { text: "The step timed out. Raise its timeout or check the app is responding.", fix: "app" } },
  { test: /\b404\b|not found/i, hint: { text: "The app returned not found. Check the IDs passed into the step.", fix: "workflow" } },
  { test: /\b(400|422)\b|bad request|unprocessable|validation/i, hint: { text: "The app rejected the input. Check the step's fields.", fix: "workflow" } },
  { test: /\b5\d\d\b|internal server error|bad gateway|service unavailable/i, hint: { text: "The app had a server error. Retry, or add retries to the step.", fix: "app" } },
  { test: /not JSON|Unexpected token|JSON\.parse/i, hint: { text: "Something expected JSON and got text. Check the template or the response.", fix: "workflow" } },
];

export function errorHint(error: string | null | undefined): ErrorHint | null {
  if (!error) return null;
  return rules.find((rule) => rule.test.test(error))?.hint ?? null;
}

// Where to send someone to fix it: the app page holds its credentials and base URL.
export function hintHref(hint: ErrorHint, step: { integrationId: string | null; workflowId: string; stepKey?: string }): string | null {
  if ((hint.fix === "credential" || hint.fix === "app") && step.integrationId) return `/integrations/${step.integrationId}${hint.fix === "credential" ? "#credentials" : ""}`;
  if (hint.fix === "credential") return "/credentials";
  if (hint.fix === "workflow" || hint.fix === "app") return `/workflows/${step.workflowId}`;
  return null;
}

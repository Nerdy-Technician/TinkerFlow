import { errorHint } from "../runs/error-hint";

export type CredentialStatus = "not-needed" | "missing" | "rejected" | "working" | "untested";

export const credentialStatusLabels: Record<CredentialStatus, { text: string; tone: "ok" | "bad" | "warn" | "muted" }> = {
  "not-needed": { text: "No credential needed", tone: "muted" },
  missing: { text: "No credential", tone: "warn" },
  rejected: { text: "Credential rejected", tone: "bad" },
  working: { text: "Credential working", tone: "ok" },
  untested: { text: "Credential not used yet", tone: "muted" },
};

// "Working" means the last call a workflow made to this app succeeded. A failed call only counts against
// the credential when the error reads like an auth failure; a timeout says nothing about the key.
export function credentialStatus(app: {
  authType: string;
  hasSecret: boolean;
  credentialCount: number;
  authOptional?: boolean;
  lastCall: { status: string; error: string | null } | null;
}): CredentialStatus {
  const hasAny = app.hasSecret || app.credentialCount > 0;
  if (!hasAny) return app.authType === "none" || app.authOptional ? "not-needed" : "missing";
  if (!app.lastCall) return "untested";
  if (app.lastCall.status === "succeeded") return "working";
  return errorHint(app.lastCall.error)?.fix === "credential" ? "rejected" : "untested";
}

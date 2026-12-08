export type SetupState = "ready" | "no-url" | "no-credential";

export function setupState(app: { baseUrl: string; authType: string; hasSecret: boolean; credentialCount: number; authOptional: boolean }): SetupState {
  if (!app.baseUrl) return "no-url";
  if (app.authType === "none" || app.authOptional || app.hasSecret || app.credentialCount > 0) return "ready";
  return "no-credential";
}

export function installNotice(input: { warnings: string[]; credentialSaved: boolean; host?: { reachable: boolean; detail: string } }): string {
  const parts = ["Installed."];
  if (input.host && !input.host.reachable) parts.push(`Your server didn't answer (${input.host.detail}); actions will fail until it does.`);
  parts.push(...input.warnings);
  parts.push(input.credentialSaved ? "The credential is saved." : "Add the credential below to start calling it.");
  return parts.join(" ");
}

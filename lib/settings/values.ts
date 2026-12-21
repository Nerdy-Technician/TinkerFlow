import { asRole, type Role } from "../auth/roles";

export type InstanceSettings = {
  instanceName: string;
  runRetentionDays: number;
  allowLocalSignIn: boolean;
  blockLocalAdmins: boolean;
  requireTwoFactor: boolean;
  approvalsNeedSignIn: boolean;
  externalAutoCreate: boolean;
  externalDefaultRole: Role;
  allowedEmailDomains: string[];
  setupComplete: boolean;
  publicUrl: string;
  aiModel: string;
  failureNotifyEmail: string;
  failureNotifyCredentialId: string;
  failureChannel: string;
  failureChannelUrl: string;
  gelfUrl: string;
  alertInboxToken: string;
  alertFallbackWorkflowId: string;
  oidcIssuer: string;
  oidcClientId: string;
  oidcClientSecretCiphertext: string;
  ldapUrl: string;
  ldapBindDn: string;
  ldapBindPasswordCiphertext: string;
  ldapSearchBase: string;
  ldapUserFilter: string;
};

export const defaultSettings: InstanceSettings = {
  instanceName: "TinkerFlow",
  runRetentionDays: 30,
  allowLocalSignIn: true,
  blockLocalAdmins: false,
  requireTwoFactor: false,
  approvalsNeedSignIn: false,
  externalAutoCreate: true,
  externalDefaultRole: "viewer",
  allowedEmailDomains: [],
  setupComplete: false,
  publicUrl: "",
  aiModel: "",
  failureNotifyEmail: "",
  failureNotifyCredentialId: "",
  failureChannel: "",
  failureChannelUrl: "",
  gelfUrl: "",
  alertInboxToken: "",
  alertFallbackWorkflowId: "",
  oidcIssuer: "",
  oidcClientId: "",
  oidcClientSecretCiphertext: "",
  ldapUrl: "",
  ldapBindDn: "",
  ldapBindPasswordCiphertext: "",
  ldapSearchBase: "",
  ldapUserFilter: "",
};

export function parseSettings(raw: unknown): InstanceSettings {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const days = Number(value.runRetentionDays);
  return {
    instanceName: typeof value.instanceName === "string" && value.instanceName.trim() ? value.instanceName.trim().slice(0, 60) : defaultSettings.instanceName,
    runRetentionDays: Number.isInteger(days) && days >= 0 && days <= 3650 ? days : defaultSettings.runRetentionDays,
    allowLocalSignIn: typeof value.allowLocalSignIn === "boolean" ? value.allowLocalSignIn : defaultSettings.allowLocalSignIn,
    blockLocalAdmins: value.blockLocalAdmins === true,
    requireTwoFactor: value.requireTwoFactor === true,
    approvalsNeedSignIn: value.approvalsNeedSignIn === true,
    externalAutoCreate: typeof value.externalAutoCreate === "boolean" ? value.externalAutoCreate : defaultSettings.externalAutoCreate,
    externalDefaultRole: value.externalDefaultRole === undefined ? defaultSettings.externalDefaultRole : asRole(value.externalDefaultRole),
    allowedEmailDomains: Array.isArray(value.allowedEmailDomains) ? normalizeDomains(value.allowedEmailDomains.join(",")) : [],
    setupComplete: value.setupComplete === true,
    publicUrl: httpUrl(value.publicUrl),
    aiModel: shortText(value.aiModel, 80),
    failureNotifyEmail: emailOrBlank(value.failureNotifyEmail),
    failureNotifyCredentialId: shortText(value.failureNotifyCredentialId, 80),
    failureChannel: ["webhook", "ntfy", "gotify", "discord", "slack", "teams", "telegram"].includes(String(value.failureChannel)) ? String(value.failureChannel) : "",
    failureChannelUrl: looseHttp(value.failureChannelUrl),
    gelfUrl: gelfTarget(value.gelfUrl),
    alertInboxToken: typeof value.alertInboxToken === "string" && /^[A-Za-z0-9_-]{20,80}$/.test(value.alertInboxToken) ? value.alertInboxToken : "",
    alertFallbackWorkflowId: shortText(value.alertFallbackWorkflowId, 80),
    oidcIssuer: httpUrl(value.oidcIssuer, true),
    oidcClientId: shortText(value.oidcClientId, 200),
    oidcClientSecretCiphertext: shortText(value.oidcClientSecretCiphertext, 4000),
    ldapUrl: shortText(value.ldapUrl, 300),
    ldapBindDn: shortText(value.ldapBindDn, 300),
    ldapBindPasswordCiphertext: shortText(value.ldapBindPasswordCiphertext, 4000),
    ldapSearchBase: shortText(value.ldapSearchBase, 300),
    ldapUserFilter: shortText(value.ldapUserFilter, 300),
  };
}

function shortText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function httpUrl(value: unknown, keepPath = false) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (!keepPath) return url.origin;
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return "";
  }
}

function looseHttp(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

function gelfTarget(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return "";
  if (value.trim().startsWith("udp://")) {
    try {
      const url = new URL(value.trim());
      return `udp://${url.hostname}${url.port ? `:${url.port}` : ":12201"}`;
    } catch {
      return "";
    }
  }
  return httpUrl(value, true);
}

function emailOrBlank(value: unknown) {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? value.trim().toLowerCase() : "";
}

export function normalizeDomains(input: string): string[] {
  return [
    ...new Set(
      input
        .split(/[\s,]+/)
        .map((domain) => domain.trim().toLowerCase().replace(/^@/, ""))
        .filter((domain) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)),
    ),
  ];
}

export function emailAllowed(email: string, domains: string[]): boolean {
  if (domains.length === 0) return true;
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  return domains.includes(domain);
}

export type ExternalSignInDecision = { allow: false; reason: string } | { allow: true; create: { role: Role } | null };

export function decideExternalSignIn(input: {
  email: string;
  existing: { disabled: boolean } | null;
  userCount: number;
  settings: InstanceSettings;
}): ExternalSignInDecision {
  if (input.existing) return input.existing.disabled ? { allow: false, reason: "disabled" } : { allow: true, create: null };
  // The first admin is created in the first-run wizard, so SSO can't claim an empty instance.
  if (input.userCount === 0) return { allow: false, reason: "setup_first" };
  if (!input.settings.externalAutoCreate) return { allow: false, reason: "not_invited" };
  if (!emailAllowed(input.email, input.settings.allowedEmailDomains)) return { allow: false, reason: "domain" };
  return { allow: true, create: { role: input.settings.externalDefaultRole } };
}

const noisyPath = /\/(login|logout|reset-password)$/i;

export function operationIsNoisy(input: { path: string; tags?: string[]; security?: unknown; globalSecurity?: unknown }) {
  if (noisyPath.test(input.path) || input.path === "/{path}" || input.path.endsWith("/{path}") || input.path.includes("/content/{path}")) return true;
  if ((input.tags ?? []).some((tag) => tag.toLowerCase() === "staticresource")) return true;
  const security = input.security === undefined ? input.globalSecurity : input.security;
  return !Array.isArray(security) || security.length === 0;
}

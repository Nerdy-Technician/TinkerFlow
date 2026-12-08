export function appIconSrc(app: { id: string; iconUrl: string | null; hasUpload: boolean }) {
  if (app.hasUpload) return `/api/integrations/${app.id}/icon`;
  return app.iconUrl;
}

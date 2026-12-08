declare module "swagger2openapi" {
  export function convertObj(
    swagger: unknown,
    options: { patch?: boolean; warnOnly?: boolean },
    callback: (error: Error | null, result?: { openapi?: unknown }) => void,
  ): void;
}

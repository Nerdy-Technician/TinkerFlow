import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyWebhook(request: Request, raw: string, workflow: { token: string; verify: string; header: string }): string | null {
  if (workflow.verify === "header") {
    const name = workflow.header || "x-tinkerflow-token";
    if (!same(request.headers.get(name) ?? "", workflow.token)) return "The webhook token header did not match.";
  }
  if (workflow.verify === "hmac") {
    const name = workflow.header || "x-hub-signature-256";
    const given = request.headers.get(name) ?? "";
    const digest = createHmac("sha256", workflow.token).update(raw).digest("hex");
    if (!same(given, `sha256=${digest}`) && !same(given, digest)) return "The webhook signature did not match.";
  }
  return null;
}

function same(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

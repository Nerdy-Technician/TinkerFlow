import { evaluateCondition } from "../runner/condition";
import { conditionOperators, type ConditionOperator } from "../runner/condition";
import { renderTemplate } from "../runner/template";

export type AlertRoute = { id: string; name: string; field: string; op: string; value: string; workflowId: string; tenantField: string; enabled: boolean };
export type TenantRef = { id: string; name: string; slug: string };

// The first enabled route whose condition holds wins. A route with no field matches every alert,
// which makes a handy catch-all at the bottom of the list.
export function routeAlert(body: unknown, routes: AlertRoute[], tenants: TenantRef[]): { route: AlertRoute; tenant: TenantRef | null; tenantNote: string } | null {
  const context = { trigger: { body } };
  for (const route of routes) {
    if (!route.enabled) continue;
    const op = (conditionOperators as readonly string[]).includes(route.op) ? (route.op as ConditionOperator) : "equals";
    if (route.field.trim() && !evaluateCondition({ left: asTemplate(route.field), op, right: route.value }, context)) continue;
    if (!route.tenantField.trim()) return { route, tenant: null, tenantNote: "" };
    const named = String(renderTemplate(asTemplate(route.tenantField), context) ?? "").trim().toLowerCase();
    const tenant = tenants.find((item) => item.slug.toLowerCase() === named || item.name.toLowerCase() === named) ?? null;
    return { route, tenant, tenantNote: tenant ? "" : named ? `No tenant called "${named}".` : "The alert didn't name a customer." };
  }
  return null;
}

// Fields can be written as a bare path (severity, data.host) or as a full {{ }} expression.
export function asTemplate(field: string): string {
  const trimmed = field.trim();
  return trimmed.includes("{{") ? trimmed : `{{ trigger.body.${trimmed.replace(/^trigger\.body\./, "")} }}`;
}

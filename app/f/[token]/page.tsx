import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { FormPreview } from "@/components/form-preview";
import { submitForm } from "@/lib/actions/forms";
import { headers } from "next/headers";
import { getDb } from "@/lib/db/client";
import { clientIp, hit, PUBLIC_LIMIT, PUBLIC_WINDOW_MS } from "@/lib/security/limits";
import { workflows } from "@/lib/db/schema";
import { safeFormNext } from "@/lib/forms/access";
import { choicesForField } from "@/lib/forms/choices";
import { formDirectory, tenantNameFor } from "@/lib/forms/directory";
import { openForm } from "@/lib/forms/gate";
import { staticChoices } from "@/lib/forms/parse";
import type { FormField, FormOptions } from "@/lib/workflows/types";

export default async function FormPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await params;
  const query = await searchParams;
  const error = typeof query.error === "string" ? query.error : undefined;
  const notice = typeof query.notice === "string" ? query.notice : undefined;
  const [workflow] = await getDb().select().from(workflows).where(eq(workflows.webhookToken, token));
  if (!workflow || workflow.triggerType !== "form") notFound();
  const limited = await hit(`pub:${token}:${clientIp(await headers())}`, PUBLIC_LIMIT, PUBLIC_WINDOW_MS);
  if (!limited.allowed) {
    return (
      <main className="mx-auto grid min-h-full max-w-md content-center gap-4 p-6">
        <p className="notice notice-bad">Too many requests. Try again in {limited.retryAfterSec} seconds.</p>
      </main>
    );
  }
  const gate = await openForm(workflow);
  const back = safeFormNext(`/f/${token}${queryString(query)}`);
  if (gate.decision === "signin") redirect(`/login?next=${encodeURIComponent(back)}`);
  const fields = (Array.isArray(workflow.formFields) ? workflow.formFields : []) as FormField[];
  const shown = fields.length > 0 ? fields : [{ key: "input", label: "Input", type: "textarea" as const, required: true }];
  const options = (workflow.formOptions ?? {}) as FormOptions;
  const title = options.title?.trim() || workflow.name;
  if (gate.decision === "closed" || gate.decision === "deny") {
    return (
      <FormShell title={title}>
        <p className="notice notice-bad">{gate.decision === "closed" ? "This form is limited to a tenant, and none is chosen yet." : "You don't have access to this form."}</p>
      </FormShell>
    );
  }
  const directory = await formDirectory(gate.user);
  const tenantName = await tenantNameFor(workflow.tenantId, gate.user?.id ?? null);
  const seeds = Object.fromEntries(
    shown.flatMap((field) => {
      if (field.type !== "hidden") return [];
      if (field.prefill === "tenant") return [[field.key, tenantName]];
      if (field.prefill === "query") return [[field.key, firstQuery(query[field.key]) || field.defaultValue || ""]];
      return [[field.key, field.defaultValue ?? ""]];
    }),
  );
  const choices = await Promise.all(
    shown.map((field) => {
      if (field.type === "select" || field.type === "radio" || field.type === "multiselect") return choicesForField(field, { tenantId: workflow.tenantId });
      if (field.type === "user") return Promise.resolve(directory.users);
      if (field.type === "tenant") return Promise.resolve(directory.tenants);
      return Promise.resolve(staticChoices(field.options ?? ""));
    }),
  );

  return (
    <FormShell title={title} intro={options.intro}>
      {error ? <p className="notice notice-bad">{error}</p> : null}
      {notice ? (
        <section className="panel grid gap-2 p-5">
          <h2 className="text-sm font-semibold">Received</h2>
          <p className="text-[13px] text-muted">{notice}</p>
          <a href={`/f/${token}`} className="btn w-fit">
            Submit another
          </a>
        </section>
      ) : (
        <form action={submitForm.bind(null, token)}>
          <FormPreview name={title} intro={options.intro} submitLabel={options.submit} fields={shown} choices={choices} seeds={seeds} named showTitle={false} />
        </form>
      )}
    </FormShell>
  );
}

function firstQuery(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function queryString(query: Record<string, string | string[] | undefined>): string {
  const kept = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (key === "error" || key === "notice" || typeof value !== "string") continue;
    kept.set(key, value);
  }
  const text = kept.toString();
  return text ? `?${text}` : "";
}

function FormShell({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-xl content-center gap-6 px-6 py-16">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/wordmark.svg" alt="TinkerFlow" className="h-8 w-fit dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/wordmark-white.svg" alt="" className="hidden h-8 w-fit dark:block" />
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-1 text-[13px] text-muted">{intro || "Submit this form to start the workflow."}</p>
      </div>
      {children}
    </main>
  );
}

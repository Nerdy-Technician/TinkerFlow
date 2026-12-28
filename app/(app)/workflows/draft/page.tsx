import { SubmitButton } from "@/components/auth-fields";
import { Notices, PageBody, PageHeader } from "@/components/ui";
import { draftWorkflow } from "@/lib/actions/draft";
import { requireRole } from "@/lib/auth/session";

const examples = [
  "When a webhook arrives with a ticket id, look the ticket up, and if its priority is high, post it to our team chat.",
  "Every weekday at 7am, list devices that haven't checked in for two days and email the list to the helpdesk.",
  "A form for new starters asks for their name, email and office, then creates their Microsoft 365 account and assigns a licence.",
];

export default async function DraftPage({ searchParams }: { searchParams: Promise<{ error?: string; d?: string }> }) {
  await requireRole("editor");
  const { error, d } = await searchParams;
  const ready = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

  return (
    <>
      <PageHeader back={{ href: "/workflows", label: "Workflows" }} title="Draft with AI" description="Describe the job. You get a draft workflow, using your installed apps, to review before it runs." />
      <PageBody className="grid content-start gap-4">
        <div className="grid max-w-2xl gap-4">
          <Notices error={error} />
          {ready || error ? null : <p className="notice notice-warn">Set ANTHROPIC_API_KEY on the web process to draft workflows. Everything else works without it.</p>}
          <form action={draftWorkflow} className="panel grid gap-3 p-4">
            <label htmlFor="draft-description" className="label">
              What should the workflow do?
            </label>
            <textarea
              id="draft-description"
              name="description"
              rows={6}
              required
              minLength={10}
              maxLength={4000}
              defaultValue={d ?? ""}
              placeholder="When…, then…"
              className="field"
            />
            <p className="hint">Say what starts it, what it should look up or change, and where the result goes. Name the apps you have in mind.</p>
            <div className="flex justify-end">
              <div className="w-48">
                <SubmitButton pendingLabel="Drafting…">Draft workflow</SubmitButton>
              </div>
            </div>
          </form>
          <section className="grid gap-2">
            <p className="label">For example</p>
            <ul className="grid gap-2">
              {examples.map((example) => (
                <li key={example} className="rounded-md border border-line bg-surface px-3 py-2 text-[13px] text-muted">
                  {example}
                </li>
              ))}
            </ul>
          </section>
          <p className="hint">The draft lands in the Drafts folder, unpublished. Check every step, add credentials, test it with the play button, then publish.</p>
        </div>
      </PageBody>
    </>
  );
}

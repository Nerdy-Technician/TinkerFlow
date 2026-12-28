import Link from "next/link";
import { Icon } from "./ui";

// Forms and Apps are easy to confuse: a form starts one workflow, an app is a page that lists forms.
export function FormsAppsExplainer({ current }: { current: "forms" | "apps" }) {
  return (
    <details className="panel group">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-[13px]">
        <Icon name="puzzle" className="h-4 w-4 text-ember" />
        <span className="font-medium">How forms and apps fit together</span>
        <span className="ml-auto text-xs text-muted group-open:hidden">Show</span>
        <span className="ml-auto hidden text-xs text-muted group-open:inline">Hide</span>
      </summary>
      <div className="grid gap-4 border-t border-line p-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center">
        <Step title="Workflow" active={false}>
          Does the work: calls your apps, waits for approval, replies.
        </Step>
        <Arrow />
        <Step title="Form" active={current === "forms"} href={current === "forms" ? undefined : "/forms"}>
          A workflow whose trigger is a form. Each form has its own link, <code className="font-mono text-[11px]">/f/…</code>, and starts that one workflow.
        </Step>
        <Arrow />
        <Step title="App" active={current === "apps"} href={current === "apps" ? undefined : "/apps"}>
          A branded page, <code className="font-mono text-[11px]">/p/…</code>, that lists several forms for one client. Share one link instead of many.
        </Step>
      </div>
      <p className="border-t border-line px-4 py-2.5 text-xs text-muted">
        Send a form link for a one-off request. Make an app when a client should see everything they can ask for in one place, signed in or limited to their tenant.
      </p>
    </details>
  );
}

function Step({ title, active, href, children }: { title: string; active: boolean; href?: string; children: React.ReactNode }) {
  const body = (
    <>
      <span className={`block text-[13px] font-semibold ${active ? "text-ember" : ""}`}>{title}</span>
      <span className="mt-0.5 block text-xs text-muted">{children}</span>
    </>
  );
  const className = `rounded-lg border p-3 ${active ? "border-ember/40 bg-ember/5" : "border-line"}`;
  return href ? (
    <Link href={href} className={`${className} hover:border-line-strong`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

function Arrow() {
  return <span className="hidden text-muted md:block" aria-hidden>→</span>;
}

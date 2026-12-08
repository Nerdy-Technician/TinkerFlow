import Link from "next/link";
import { count } from "drizzle-orm";
import { finishSetup, saveSetupName } from "@/lib/actions/setup";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { integrations, workflows } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings/store";

export default async function SetupPage() {
  const user = await currentUser();
  const admin = hasRole(user.role, "admin");
  const settings = await getSettings();
  const db = getDb();
  const [apps] = await db.select({ value: count() }).from(integrations);
  const [flows] = await db.select({ value: count() }).from(workflows);
  const appCount = Number(apps?.value ?? 0);
  const flowCount = Number(flows?.value ?? 0);

  return (
    <div className="mx-auto grid w-full max-w-xl gap-6 px-6 py-10">
      <div className="grid justify-items-center gap-3 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark.svg" alt="TinkerFlow" className="h-10 w-auto dark:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark-white.svg" alt="" className="hidden h-10 w-auto dark:block" />
        <h1 className="text-xl font-semibold">Set up this instance</h1>
        <p className="text-[13px] text-muted">Name it, add an app from a spec, then make the first workflow. You can leave and come back.</p>
      </div>

      <ol className="grid gap-3">
        <li className="panel p-4">
          <Step n={1} title="Name and public URL" done={settings.instanceName !== "TinkerFlow" && Boolean(settings.publicUrl || process.env.AUTH_URL)} />
          {admin ? (
            <form action={saveSetupName} className="mt-3 grid gap-2">
              <label htmlFor="setup-name" className="sr-only">
                Instance name
              </label>
              <input id="setup-name" name="instanceName" defaultValue={settings.instanceName} className="field" />
              <input id="setup-url" name="publicUrl" defaultValue={settings.publicUrl} placeholder="https://flow.example.com" aria-label="Public URL" className="field" />
              <button type="submit" className="btn btn-sm">
                Save
              </button>
            </form>
          ) : (
            <p className="hint mt-2">An admin names the instance. It is currently {settings.instanceName}.</p>
          )}
        </li>
        <li className="panel p-4">
          <Step n={2} title="Add an app" done={appCount > 0} detail={appCount > 0 ? `${appCount} installed` : "None yet"} />
          <div className="mt-3 flex gap-2">
            <Link href="/integrations/store" className="btn btn-sm">
              App store
            </Link>
            <Link href="/integrations/new" className="btn btn-sm">
              Upload a spec
            </Link>
          </div>
        </li>
        <li className="panel p-4">
          <Step n={3} title="Create a workflow" done={flowCount > 0} detail={flowCount > 0 ? `${flowCount} saved` : "None yet"} />
          <Link href="/workflows/new" className="btn btn-sm mt-3">
            New workflow
          </Link>
        </li>
      </ol>

      {admin ? (
        <form action={finishSetup} className="flex justify-end">
          <button type="submit" className="btn btn-primary">
            Finish setup
          </button>
        </form>
      ) : (
        <p className="hint text-center">An admin finishes setup. You can still look around.</p>
      )}
    </div>
  );
}

function Step({ n, title, done, detail }: { n: number; title: string; done: boolean; detail?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs ${done ? "bg-ok/15 text-ok" : "bg-sunken text-muted"}`}>{done ? "✓" : n}</span>
      <span className="text-sm font-medium">{title}</span>
      {detail ? <span className="ml-auto text-xs text-muted">{detail}</span> : null}
    </div>
  );
}

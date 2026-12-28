import Link from "next/link";
import { count } from "drizzle-orm";
import { SetupSteps, type SetupStepId } from "@/components/setup-steps";
import { TwoFactor } from "@/components/two-factor";
import { finishSetup, saveSetupName, saveSetupSecurity } from "@/lib/actions/setup";
import { hasRole } from "@/lib/auth/roles";
import { currentUser, hasTwoFactor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { integrations, workflows } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings/store";

const steps: SetupStepId[] = ["instance", "security", "apps"];

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ step?: string; error?: string }> }) {
  const params = await searchParams;
  const step: SetupStepId = steps.includes(params.step as SetupStepId) ? (params.step as SetupStepId) : "instance";
  const user = await currentUser();
  const admin = hasRole(user.role, "admin");
  const settings = await getSettings();

  return (
    <div className="mx-auto grid w-full max-w-xl gap-6 px-6 py-10">
      <div className="grid gap-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark.svg" alt="TinkerFlow" className="h-8 w-fit dark:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark-white.svg" alt="" className="hidden h-8 w-fit dark:block" />
        <SetupSteps current={step} />
      </div>

      {!admin ? (
        <p className="notice">An admin finishes setting up this instance. You can still look around.</p>
      ) : step === "instance" ? (
        <InstanceStep instanceName={settings.instanceName} publicUrl={settings.publicUrl || process.env.AUTH_URL || ""} />
      ) : step === "security" ? (
        <SecurityStep userId={user.id} email={user.email} canUseTwoFactor={user.authSource === "local" && user.hasPassword} hasTwoFactor={await hasTwoFactor(user.id)} requireTwoFactor={settings.requireTwoFactor} error={params.error} />
      ) : (
        <AppsStep />
      )}
    </div>
  );
}

function Heading({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-1 text-[13px] text-muted">{description}</p>
    </div>
  );
}

function InstanceStep({ instanceName, publicUrl }: { instanceName: string; publicUrl: string }) {
  return (
    <section className="grid gap-4">
      <Heading title="Name this instance" description="The name shows in the sidebar, on the sign-in page and in emails. The public URL is used in links to forms, portals and webhooks." />
      <form action={saveSetupName} className="panel grid gap-4 p-4">
        <div className="grid gap-1.5">
          <label htmlFor="setup-name" className="label">
            Instance name
          </label>
          <input id="setup-name" name="instanceName" defaultValue={instanceName} required className="field" />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="setup-url" className="label">
            Public URL
          </label>
          <input id="setup-url" name="publicUrl" type="url" defaultValue={publicUrl} placeholder="https://flow.example.com" className="field" />
          <p className="hint">The address people use to reach TinkerFlow, usually the same as AUTH_URL.</p>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="btn btn-primary btn-sm">
            Save and continue
          </button>
        </div>
      </form>
    </section>
  );
}

function SecurityStep(props: { userId: string; email: string; canUseTwoFactor: boolean; hasTwoFactor: boolean; requireTwoFactor: boolean; error?: string }) {
  return (
    <section className="grid gap-4">
      <Heading title="Secure sign-in" description="Two-factor sign-in asks for a code from an authenticator app after the password. Both are optional, and you can change them later in Settings." />
      {props.canUseTwoFactor ? <TwoFactor userId={props.userId} email={props.email} returnTo="/setup?step=security" /> : null}
      <form action={saveSetupSecurity} className="panel grid gap-3 p-4">
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" name="requireTwoFactor" defaultChecked={props.requireTwoFactor} disabled={!props.hasTwoFactor} className="mt-0.5 accent-[var(--ember)]" />
          <span>
            <span className="font-medium">Require two-factor for everyone with a password</span>
            <span className="hint block">{props.hasTwoFactor ? "People will be asked to set it up the next time they sign in." : "Turn on two-factor for yourself first, so you can't be locked out."}</span>
          </span>
        </label>
        {props.error ? <p className="notice notice-bad">{props.error}</p> : null}
        <div className="flex items-center justify-between">
          <Link href="/setup?step=instance" className="btn btn-sm">
            Back
          </Link>
          <button type="submit" className="btn btn-primary btn-sm">
            Continue
          </button>
        </div>
      </form>
    </section>
  );
}

async function AppsStep() {
  const db = getDb();
  const [apps] = await db.select({ value: count() }).from(integrations);
  const [flows] = await db.select({ value: count() }).from(workflows);
  const appCount = Number(apps?.value ?? 0);
  const flowCount = Number(flows?.value ?? 0);

  return (
    <section className="grid gap-4">
      <Heading title="Add your first app" description="Every app with an OpenAPI spec becomes a set of actions you can use in workflows. You can skip this and do it later." />
      <div className="panel grid gap-3 p-4">
        <Check done={appCount > 0} title="Add an app" detail={appCount > 0 ? `${appCount} installed` : "None yet"} />
        <div className="flex flex-wrap gap-2">
          <Link href="/integrations/store" className="btn btn-sm">
            App store
          </Link>
          <Link href="/integrations/new" className="btn btn-sm">
            Upload a spec
          </Link>
        </div>
      </div>
      <div className="panel grid gap-3 p-4">
        <Check done={flowCount > 0} title="Create a workflow" detail={flowCount > 0 ? `${flowCount} saved` : "None yet"} />
        <Link href="/workflows/new" className="btn btn-sm w-fit">
          New workflow
        </Link>
      </div>
      <form action={finishSetup} className="flex items-center justify-between">
        <Link href="/setup?step=security" className="btn btn-sm">
          Back
        </Link>
        <button type="submit" className="btn btn-primary">
          {appCount > 0 ? "Finish setup" : "Skip and finish"}
        </button>
      </form>
    </section>
  );
}

function Check({ title, done, detail }: { title: string; done: boolean; detail: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs ${done ? "bg-ok/15 text-ok" : "bg-sunken text-muted"}`}>{done ? "✓" : "·"}</span>
      <span className="text-sm font-medium">{title}</span>
      <span className="ml-auto text-xs text-muted">{detail}</span>
    </div>
  );
}

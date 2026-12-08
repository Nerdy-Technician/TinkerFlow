import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { FirstRunForm } from "@/components/first-run-form";
import { SetupSteps } from "@/components/setup-steps";
import { hasAnyUser } from "@/lib/auth/first-run-db";

export default async function FirstRunPage() {
  // Once an admin exists this page is gone for good; everyone signs in instead.
  if (await hasAnyUser()) redirect("/login");
  const tokenRequired = Boolean(process.env.SETUP_TOKEN);

  return (
    <AuthShell>
      <SetupSteps current="account" />
      <h1 className="mt-5 text-xl font-semibold">Welcome to TinkerFlow</h1>
      <p className="mt-1 text-[13px] text-muted">Create the admin account for this instance. You can add more people, and directory or SSO sign-in, once you&apos;re in.</p>
      {tokenRequired ? null : (
        <p className="notice notice-warn mt-4 text-[13px]">
          Anyone who can open this page can create the admin account. Finish setup now, or set <code>SETUP_TOKEN</code> in <code>.env</code> and restart to require it here.
        </p>
      )}
      <FirstRunForm tokenRequired={tokenRequired} />
    </AuthShell>
  );
}

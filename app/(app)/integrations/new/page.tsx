import Link from "next/link";
import { SpecSourceForm } from "@/components/spec-source-form";
import { PageBody, PageHeader } from "@/components/ui";
import { createIntegration } from "@/lib/actions/integrations";
import { redirect } from "next/navigation";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";

export default async function NewIntegrationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (!hasRole((await currentUser()).role, "editor")) redirect("/integrations");
  const params = await searchParams;

  return (
    <>
      <PageHeader
        back={{ href: "/integrations", label: "Apps" }}
        title="Add a spec"
        description="Import from a JSON or YAML file, or from a URL."
        actions={
          <Link href="/integrations/store" className="btn">
            Browse the app store
          </Link>
        }
      />
      <PageBody>
        <SpecSourceForm action={createIntegration} error={params.error} />
      </PageBody>
    </>
  );
}
